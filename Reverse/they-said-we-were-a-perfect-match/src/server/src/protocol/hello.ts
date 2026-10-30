import {
  createHash,
  createHmac,
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
} from "node:crypto";
import { MSG_HELLO, type SessionMessage } from "../../../gen/packet.ts";
import { Effect, Schema } from "effect";
import { type Frame } from "./frame.ts";
import { decodeHello } from "./messages.ts";

const keySize = 32;
const x25519Spki = Buffer.from("302a300506032b656e032100", "hex");

const SessionKey = Schema.Uint8Array.pipe(
  Schema.check(Schema.isBetweenLength(keySize, keySize)),
);

export class SessionKeys extends Schema.Class<
  SessionKeys,
  { readonly brand: unique symbol }
>("SessionKeys")({
  encC2s: SessionKey,
  encS2c: SessionKey,
  macC2s: SessionKey,
  macS2c: SessionKey,
}) {}

export class HelloError extends Schema.TaggedError<
  HelloError,
  { readonly brand: unique symbol }
>()("HelloError", {
  error: Schema.Defect(),
}) {}

export const acceptHello = Effect.fn("hello.accept")(function* (frame: Frame) {
  const result = yield* Effect.try({
    try: () => handshake(frame),
    catch: (error) => new HelloError({ error }),
  });
  return result;
});

function handshake(frame: Frame): {
  readonly message: SessionMessage;
  readonly keys: SessionKeys;
} | null {
  if (
    frame.type !== MSG_HELLO ||
    frame.sequence === 0 ||
    frame.sequence > 0x7fffffff
  ) {
    return null;
  }

  const hello = decodeHello(frame.payload);
  if (!hello) {
    return null;
  }

  const pair = generateKeyPairSync("x25519");

  const serverKey = Buffer.from(
    pair.publicKey.export({ format: "der", type: "spki" }),
  ).subarray(-keySize);
  const clientKey = createPublicKey({
    key: Buffer.concat([x25519Spki, hello.publicKey]),
    format: "der",
    type: "spki",
  });

  let shared: Buffer;

  try {
    shared = diffieHellman({
      privateKey: pair.privateKey,
      publicKey: clientKey,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      (error.code === "ERR_OSSL_FAILED_DURING_DERIVATION" ||
        error.code === "ERR_CRYPTO_OPERATION_FAILED")
    ) {
      return null;
    }

    throw error;
  }

  try {
    const salt = createHash("sha256")
      .update(hello.publicKey)
      .update(serverKey)
      .update(Buffer.from([hello.version]))
      .digest();

    const prk = createHmac("sha256", salt).update(shared).digest();

    const expand = (slot: number) =>
      createHmac("sha256", prk)
        .update(Buffer.from([slot, 1]))
        .digest();

    const keys = new SessionKeys({
      encC2s: expand(0),
      encS2c: expand(1),
      macC2s: expand(2),
      macS2c: expand(3),
    });

    prk.fill(0);

    return { message: { serverKey }, keys };
  } finally {
    shared.fill(0);
  }
}
