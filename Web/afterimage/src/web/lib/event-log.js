import { createHash, randomUUID } from "node:crypto";

const PAYLOAD_LIMIT = 32 * 1024;

function jsonText(value) {
  try {
    const text = JSON.stringify(value, (_key, item) =>
      typeof item === "bigint" ? item.toString() : item,
    );
    return typeof text === "string" ? text : JSON.stringify(String(value));
  } catch {
    return JSON.stringify(String(value));
  }
}

export function payloadFields(value) {
  const text = jsonText(value);
  return {
    payload: text.slice(0, PAYLOAD_LIMIT),
    payload_encoding: "json",
    payload_bytes: Buffer.byteLength(text, "utf8"),
    payload_sha256: createHash("sha256").update(text).digest("hex"),
    payload_truncated: text.length > PAYLOAD_LIMIT,
  };
}

export function requestContext(headersList, action, payload, identity = {}) {
  const clientId =
    typeof identity.clientId === "string" &&
    /^[a-f0-9]{32}$/.test(identity.clientId)
      ? identity.clientId
      : null;

  return {
    request_id: randomUUID(),
    action,
    client_id: clientId || "unknown",
    client_id_source: clientId
      ? identity.issued
        ? "issued"
        : "cookie"
      : "unavailable",
    user_agent: (headersList.get("user-agent") || "").slice(0, 256),
    ...payloadFields(payload),
  };
}

export function rateKey(context, prefix) {
  return `${prefix}:client:${context.client_id || "unknown"}`;
}

export function logEvent(event, fields = {}) {
  const record = {
    event_id: randomUUID(),
    timestamp: new Date().toISOString(),
    component: "afterimage-web",
    event,
    ...fields,
  };
  try {
    console.log(JSON.stringify(record));
  } catch {
    console.log(JSON.stringify({ event, serialization_error: true }));
  }
}

export function logOutcome(context, result) {
  const failed = Boolean(result?.error || result?.phase === "error");
  logEvent("submission_outcome", {
    request_id: context.request_id,
    action: context.action,
    client_id: context.client_id,
    payload_sha256: context.payload_sha256,
    status: failed ? "rejected" : "ok",
    error: result?.error
      ? String(result.error).slice(0, 512)
      : result?.message
        ? String(result.message).slice(0, 512)
        : undefined,
    phase: result?.phase,
    job_id: result?.jobId,
  });
  return result;
}
