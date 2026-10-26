import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { CLIENT_COOKIE, readClientId, signClientId } from "./client-id-token";

const MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

export async function resolveClientId({ secure = false } = {}) {
  try {
    const store = await cookies();
    const existing = readClientId(store.get(CLIENT_COOKIE)?.value);
    if (existing) return { clientId: existing, issued: false };

    const clientId = randomBytes(16).toString("hex");
    store.set(CLIENT_COOKIE, signClientId(clientId), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: MAX_AGE_SECONDS,
      ...(secure ? { secure: true } : {}),
    });
    return { clientId, issued: true };
  } catch {
    return { clientId: null, issued: false };
  }
}
