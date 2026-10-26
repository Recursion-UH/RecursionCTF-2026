import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

const TTL_MS = 4 * 60 * 60 * 1000;

function secret() {
  const value = process.env.PROOF_SECRET;
  if (!value || value.length < 16) {
    throw new Error("PROOF_SECRET is not configured");
  }
  return value;
}

function digest(value) {
  return createHash("sha256").update(value).digest("base64url");
}

function sign(body) {
  return createHmac("sha256", secret()).update(body).digest("base64url");
}

export function captionDigest(text) {
  return digest(text).slice(0, 22);
}

export function issueProofToken(caption, preset) {
  const body = Buffer.from(
    JSON.stringify({
      c: captionDigest(caption),
      p: preset,
      e: Date.now() + TTL_MS,
      n: randomBytes(12).toString("base64url"),
    }),
  ).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function readProofToken(token) {
  if (typeof token !== "string" || token.length < 16 || token.length > 512) {
    return null;
  }
  const cut = token.indexOf(".");
  if (cut <= 0 || cut !== token.lastIndexOf(".")) return null;
  const body = token.slice(0, cut);
  const provided = Buffer.from(token.slice(cut + 1));
  let expected;
  try {
    expected = Buffer.from(sign(body));
  } catch {
    return null;
  }
  if (
    provided.length !== expected.length ||
    !timingSafeEqual(provided, expected)
  ) {
    return null;
  }
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (
      typeof data.c !== "string" ||
      typeof data.p !== "string" ||
      typeof data.n !== "string" ||
      typeof data.e !== "number" ||
      data.e < Date.now()
    ) {
      return null;
    }
    return data;
  } catch {
    return null;
  }
}
