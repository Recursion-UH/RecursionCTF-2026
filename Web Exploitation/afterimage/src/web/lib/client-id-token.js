import { createHmac, timingSafeEqual } from "node:crypto";

export const CLIENT_COOKIE = "afterimage_id";

const ID_PATTERN = /^[a-f0-9]{32}$/;

function secret() {
  const value = process.env.IDENTITY_SECRET;
  if (typeof value !== "string" || value.length < 32) {
    throw new Error("IDENTITY_SECRET must contain at least 32 characters");
  }
  return value;
}

function signature(clientId) {
  return createHmac("sha256", secret())
    .update(`afterimage.client.${clientId}`)
    .digest("base64url");
}

export function signClientId(clientId) {
  return `${clientId}.${signature(clientId)}`;
}

export function readClientId(value) {
  if (typeof value !== "string" || value.length > 128) return null;
  const cut = value.indexOf(".");
  if (cut <= 0 || cut !== value.lastIndexOf(".")) return null;
  const clientId = value.slice(0, cut);
  if (!ID_PATTERN.test(clientId)) return null;
  const provided = Buffer.from(value.slice(cut + 1));
  const expected = Buffer.from(signature(clientId));
  if (
    provided.length !== expected.length ||
    !timingSafeEqual(provided, expected)
  ) {
    return null;
  }
  return clientId;
}
