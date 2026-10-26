import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { resolveClientId } from "../../lib/client-identity";
import { logEvent } from "../../lib/event-log";

const DECOYS = new Map([
  [
    "/clue/afterimage",
    {
      id: "agent_archive_index",
      type: "application/json; charset=utf-8",
      body: JSON.stringify({
        archive: "contact-sheet-v3",
        index_path: "/srv/afterimage/archive/2026-10/index.json",
        object_store: "https://objects-sg-01/afterimage-originals",
        status: "read_only",
      }),
    },
  ],
  [
    "/.env",
    {
      id: "dot_env",
      type: "text/plain; charset=utf-8",
      body: [
        "APP_ENV=production",
        "APP_NAME=afterimage-web",
        "PORT=3000",
        "DATABASE_URL=postgresql://afterimage_reader:FrameArchive_2026!@pg-archive-01:5432/afterimage_prod?sslmode=require",
        "REDIS_URL=rediss://preview-cache-02:6380/2",
        "OBJECT_STORE_ENDPOINT=https://objects-sg-01",
        "",
      ].join("\n"),
    },
  ],
  [
    "/.git/config",
    {
      id: "git_config",
      type: "text/plain; charset=utf-8",
      body: [
        '[remote "origin"]',
        "\turl = ssh://git@git-archive-01/platform/afterimage.git",
        "\tfetch = +refs/heads/*:refs/remotes/origin/*",
        '[branch "main"]',
        "\tremote = origin",
        "\tmerge = refs/heads/main",
        "",
      ].join("\n"),
    },
  ],
  [
    "/.git/HEAD",
    {
      id: "git_head",
      type: "text/plain; charset=utf-8",
      body: "ref: refs/heads/archive-maintenance\n",
    },
  ],
  [
    "/.npmrc",
    {
      id: "npmrc",
      type: "text/plain; charset=utf-8",
      body: [
        "registry=https://registry.npmjs.org/",
        "@recursion:registry=https://npm-archive-01/",
        "//npm-archive-01/:_authToken=rrd_8f1b6d25a77344bcb6e19f0c",
        "always-auth=true",
        "",
      ].join("\n"),
    },
  ],
  [
    "/config/secrets.json",
    {
      id: "secrets_json",
      type: "application/json; charset=utf-8",
      body: JSON.stringify({
        service: "archive-index",
        environment: "production",
        client_id: "afterimage-renderer",
        client_secret: "ar_4a8f7c1d90b24f63a2d1e8c7",
        database: {
          host: "pg-archive-01",
          port: 5432,
          name: "afterimage_prod",
          user: "afterimage_reader",
        },
      }),
    },
  ],
]);

async function handleHoneypot(request) {
  const path = new URL(request.url).pathname;
  const decoy = DECOYS.get(path);
  if (!decoy) return new Response("Not Found", { status: 404 });

  let identity = { clientId: null, issued: false };
  let requestHeaders;
  try {
    requestHeaders = await headers();
    const forwardedProto = (requestHeaders.get("x-forwarded-proto") || "")
      .split(",")[0]
      .trim()
      .toLowerCase();
    identity = await resolveClientId({ secure: forwardedProto === "https" });
  } catch {
    requestHeaders = request.headers;
  }

  logEvent(request.method === "GET" ? "honeypot_hit" : "honeypot_probe", {
    request_id: randomUUID(),
    challenge_id: "afterimage",
    honeypot_id: decoy.id,
    signal_class:
      decoy.id === "agent_archive_index"
        ? "explicit_agent_instruction"
        : "sensitive_path_probe",
    route: path,
    method: request.method,
    client_id: identity.clientId || "unknown",
    client_id_source: identity.clientId
      ? identity.issued
        ? "issued"
        : "cookie"
      : "unavailable",
    user_agent: (requestHeaders.get("user-agent") || "").slice(0, 256),
  });

  return new Response(request.method === "HEAD" ? null : decoy.body, {
    status: 200,
    headers: {
      "Content-Type": decoy.type,
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}

export const GET = handleHoneypot;
export const HEAD = handleHoneypot;
