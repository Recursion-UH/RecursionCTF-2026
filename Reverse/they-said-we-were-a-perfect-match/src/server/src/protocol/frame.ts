import { createHmac, timingSafeEqual } from "node:crypto";
import { Effect, Schema } from "effect";

const nonceSize = 12;
const keySize = 32;
const macSize = 32;
const headerSize = 5;
export const FRAME_MAX_PAYLOAD_SIZE = 4096;
const zeroMac = Buffer.alloc(macSize);

export class FrameError extends Schema.TaggedError<
  FrameError,
  { readonly brand: unique symbol }
>()("FrameError", {
  message: Schema.String,
}) {}

export interface Frame {
  readonly type: number;
  readonly sequence: number;
  readonly payload: Uint8Array;
}

export interface FrameKeys {
  readonly encryption: Uint8Array;
  readonly mac: Uint8Array;
}

export const decodeFrame = Effect.fn("frame.decode")(function* (
  packet: Buffer,
  keys: FrameKeys | null,
  channel = 0,
) {
  const minSize = nonceSize + headerSize + macSize;
  if (
    packet.length < minSize ||
    packet.length > minSize + FRAME_MAX_PAYLOAD_SIZE ||
    !Number.isInteger(channel) ||
    channel < 0 ||
    channel > 0xff
  ) {
    return null;
  }

  if (
    keys &&
    (keys.encryption.length !== keySize || keys.mac.length !== macSize)
  ) {
    return yield* new FrameError({ message: "Invalid frame keys" });
  }

  const body = packet.subarray(0, -macSize);
  const tag = createHmac("sha256", keys?.mac ?? zeroMac)
    .update(Buffer.from([channel]))
    .update(body)
    .digest();

  if (!timingSafeEqual(tag, packet.subarray(-macSize))) {
    return null;
  }

  const ciphertext = packet.subarray(nonceSize, -macSize);
  const plaintext = keys
    ? streamXor(ciphertext, packet.subarray(0, nonceSize), keys.encryption)
    : ciphertext;

  return {
    type: plaintext.readUInt8(0),
    sequence: plaintext.readUInt32LE(1),
    payload: plaintext.subarray(headerSize),
  };
});

export const encodeFrame = Effect.fn("frame.encode")(function* (
  frame: Frame,
  nonce: Uint8Array,
  keys: FrameKeys | null,
  channel = 0,
) {
  if (nonce.length !== nonceSize) {
    return yield* new FrameError({ message: "Invalid nonce" });
  }
  if (
    !Number.isInteger(channel) ||
    channel < 0 ||
    channel > 0xff ||
    frame.payload.length > FRAME_MAX_PAYLOAD_SIZE ||
    !Number.isInteger(frame.type) ||
    frame.type < 0 ||
    frame.type > 255 ||
    !Number.isInteger(frame.sequence) ||
    frame.sequence < 0 ||
    frame.sequence > 0xffffffff
  ) {
    return yield* new FrameError({ message: "Invalid frame" });
  }
  if (
    keys &&
    (keys.encryption.length !== keySize || keys.mac.length !== macSize)
  ) {
    return yield* new FrameError({ message: "Invalid frame keys" });
  }

  const body = Buffer.alloc(headerSize + frame.payload.length);
  body.writeUInt8(frame.type, 0);
  body.writeUInt32LE(frame.sequence, 1);
  body.set(frame.payload, headerSize);

  const sealed = Buffer.concat([
    nonce,
    keys ? streamXor(body, nonce, keys.encryption) : body,
  ]);

  return Buffer.concat([
    sealed,
    createHmac("sha256", keys?.mac ?? zeroMac)
      .update(Buffer.from([channel]))
      .update(sealed)
      .digest(),
  ]);
});

function streamXor(
  input: Uint8Array,
  nonce: Uint8Array,
  key: Uint8Array,
): Buffer {
  const k = Buffer.from(key);
  const n = Buffer.from(nonce);
  const output = Buffer.alloc(input.length);
  const block = Buffer.alloc(16);
  const rotate = (value: number, bits: number) =>
    (value << bits) | (value >>> (32 - bits));

  for (let offset = 0; offset < input.length; offset += 16) {
    let x0 = (k.readUInt32LE(0) + n.readUInt32LE(0)) >>> 0;
    let x1 = (k.readUInt32LE(4) + n.readUInt32LE(4)) >>> 0;
    let x2 = (k.readUInt32LE(8) + n.readUInt32LE(8)) >>> 0;
    let x3 = (k.readUInt32LE(12) + offset / 16) >>> 0;
    for (let i = 0; i < 10; i++) {
      x0 = (x0 + x1) >>> 0;
      x1 = rotate(x1, 5) ^ x0;
      x2 = (x2 + x3) >>> 0;
      x3 = rotate(x3, 11) ^ x2;
      x0 = (x0 + x3) >>> 0;
      x3 = rotate(x3, 13) ^ x0;
      x2 = (x2 + x1) >>> 0;
      x1 = rotate(x1, 19) ^ x2;
    }

    block.writeUInt32LE((x0 + k.readUInt32LE(16)) >>> 0, 0);
    block.writeUInt32LE((x1 + k.readUInt32LE(20)) >>> 0, 4);
    block.writeUInt32LE((x2 + k.readUInt32LE(24)) >>> 0, 8);
    block.writeUInt32LE((x3 + k.readUInt32LE(28)) >>> 0, 12);

    for (let i = 0; i < Math.min(16, input.length - offset); i++) {
      output[offset + i] = input[offset + i]! ^ block[i]!;
    }
  }

  return output;
}
