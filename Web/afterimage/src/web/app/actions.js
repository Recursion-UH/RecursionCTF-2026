"use server";

import { headers } from "next/headers";
import { allowRequest } from "../lib/rate-limit";
import { resolveClientId } from "../lib/client-identity";
import {
  logEvent,
  logOutcome,
  rateKey,
  requestContext,
} from "../lib/event-log";
import {
  captionDigest,
  issueProofToken,
  readProofToken,
} from "../lib/proof-token";

const PRESETS = new Set(["contact", "edge"]);
const CAPTION_TEXT = /^[A-Za-z0-9 .,'-]{1,48}$/;
const MAX_TRACE = 192;
const LOOKUP_REJECTED = "That lookup is not allowed.";

function failure(message) {
  return { phase: "error", title: "Preview failed", message };
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

async function contextFor(action, payload) {
  let headersList;
  try {
    headersList = await headers();
  } catch {
    headersList = new Headers();
  }

  const proto = (headersList.get("x-forwarded-proto") || "")
    .split(",")[0]
    .trim()
    .toLowerCase();

  let identity = { clientId: null, issued: false };
  try {
    identity = await resolveClientId({ secure: proto === "https" });
  } catch {}

  return requestContext(headersList, action, payload, identity);
}

function traceOf(renderer) {
  if (!isRecord(renderer) || !isRecord(renderer.profile)) return undefined;
  const diagnostics = renderer.profile.diagnostics;
  if (!isRecord(diagnostics)) return undefined;
  return diagnostics.trace;
}

function inspectGraph(packet) {
  const ids = new Map();
  const nodes = [];
  let overflow = false;

  function walk(value, depth) {
    if (!isRecord(value)) return null;
    if (ids.has(value)) return ids.get(value);
    if (nodes.length >= 64 || depth > 8) {
      overflow = true;
      return null;
    }
    const id = nodes.length;
    ids.set(value, id);
    const node = { id, keys: Object.keys(value).sort(), children: {} };
    nodes.push(node);
    for (const [key, child] of Object.entries(value)) {
      if (isRecord(child)) {
        node.children[key] = { node: walk(child, depth + 1) };
      } else {
        node.children[key] = {
          type:
            child === null
              ? "null"
              : Array.isArray(child)
                ? "array"
                : typeof child,
        };
      }
    }
    return id;
  }

  const root = walk(packet, 0);
  return { root, nodes, overflow };
}

export async function inspectPacket(packet) {
  const context = await contextFor("inspectPacket", packet);
  logEvent("submission_received", context);
  try {
    return logOutcome(context, await inspectPacketWork(packet, context));
  } catch (error) {
    logOutcome(context, { error: "internal error" });
    throw error;
  }
}

function logRateLimit(context) {
  logEvent("rate_limited", {
    request_id: context.request_id,
    action: context.action,
    client_id: context.client_id,
    payload_sha256: context.payload_sha256,
  });
}

async function inspectPacketWork(packet, context) {
  if (!allowRequest(rateKey(context, "inspect"), 120, 60_000)) {
    logRateLimit(context);
    return { error: "Too many requests. Try again shortly." };
  }
  if (!isRecord(packet)) return { error: "Request must be a JSON object." };
  const graph = inspectGraph(packet);
  if (graph.overflow) return { error: "Request is too large." };
  return graph;
}

export async function previewJob(packet) {
  const context = await contextFor("previewJob", packet);
  logEvent("submission_received", context);
  try {
    return logOutcome(context, await previewJobWork(packet, context));
  } catch (error) {
    logOutcome(context, { error: "internal error" });
    throw error;
  }
}

async function previewJobWork(packet, context) {
  if (!allowRequest(rateKey(context, "preview"), 120, 60_000)) {
    logRateLimit(context);
    return failure("Too many requests. Try again shortly.");
  }
  if (!isRecord(packet)) return failure("Request must be a JSON object.");

  const trace = traceOf(packet.renderer);
  const wantsTrace = trace !== undefined && trace !== null;
  const visited = new WeakSet();

  function validateRole(value, role) {
    if (!isRecord(value) || Object.getPrototypeOf(value) !== Object.prototype) {
      throw new Error(`${role} must be a plain object.`);
    }
    if (visited.has(value)) return;
    visited.add(value);

    if (role === "caption") {
      if (typeof value.text !== "string" || !CAPTION_TEXT.test(value.text)) {
        throw new Error(
          "Caption must be 1 to 48 characters. Use letters, numbers, spaces, or . , ' -.",
        );
      }
      return;
    }

    if (role === "meta") {
      const extra = Object.keys(value).find(
        (name) => name !== "nonce" && name !== "attachment",
      );
      if (extra) {
        throw new Error(`meta.${extra} is not allowed.`);
      }
      if (!Object.hasOwn(value, "nonce")) {
        throw new Error("Add the preview token as meta.nonce.");
      }
      if (
        typeof value.nonce !== "string" ||
        value.nonce.length < 8 ||
        value.nonce.length > 512
      ) {
        throw new Error("The preview token must be 8 to 512 characters.");
      }
      if (!Object.hasOwn(value, "attachment")) {
        throw new Error("Add meta.attachment to link the preview details.");
      }
      if (!isRecord(value.attachment)) {
        throw new Error("meta.attachment must point to an object.");
      }
      return;
    }

    if (role === "renderer") {
      const extra = Object.keys(value).find((name) => name !== "preset");
      if (extra) {
        throw new Error(`renderer.${extra} is not allowed.`);
      }
      if (!PRESETS.has(value.preset)) {
        throw new Error('Choose "contact" or "edge" for renderer.preset.');
      }
    }
  }

  try {
    validateRole(packet.caption, "caption");
    if (wantsTrace) {
      if (packet.meta === undefined || packet.meta === null) {
        throw new Error(
          "Add a separate meta object when requesting a file lookup.",
        );
      }
      if (packet.meta === packet.caption || packet.meta === packet.renderer) {
        throw new Error(
          "meta must be a separate object from caption and renderer.",
        );
      }
      validateRole(packet.meta, "meta");
    }
    validateRole(packet.renderer, "renderer");
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Invalid request.");
  }

  const caption = packet.caption.text;
  const renderer = packet.renderer;

  if (wantsTrace) {
    if (
      typeof trace !== "string" ||
      trace.length < 1 ||
      trace.length > MAX_TRACE
    ) {
      return failure(LOOKUP_REJECTED);
    }
    const token = readProofToken(packet.token);
    if (!token) return failure("token is missing, malformed, or expired.");
    if (
      packet.meta.nonce !== packet.token ||
      packet.meta.attachment !== packet.renderer ||
      token.c !== captionDigest(caption) ||
      token.p !== renderer.preset
    ) {
      return failure("This preview could not be verified.");
    }
  }

  try {
    const response = await fetch(
      `${process.env.RUNNER_URL || "http://runner:8080"}/v1/proofs`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          caption,
          preset: renderer.preset,
          expression: wantsTrace ? trace : null,
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      },
    );
    const result = await response.json();
    if (!response.ok) {
      return failure(result.error || "Preview request was rejected.");
    }
    const receipt = {
      phase: result.phase || "complete",
      title: result.title || "Preview result",
      jobId: result.jobId,
      output: result.output || "(no diagnostic output)",
      caption,
      preset: renderer.preset,
      hasLookup: wantsTrace,
    };
    if (!wantsTrace) {
      receipt.token = issueProofToken(caption, renderer.preset);
    }
    return receipt;
  } catch {
    return failure("Preview service did not respond.");
  }
}
