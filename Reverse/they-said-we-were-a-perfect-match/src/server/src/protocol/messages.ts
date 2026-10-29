import { Effect, Schema } from "effect";
import {
  PLAYER_NAME_LENGTH,
  PLAYER_NAME_SUFFIX_LENGTH,
} from "../world/constants.ts";
import {
  DialogId,
  DialogResult,
  EditAction,
  FRAME_PROTOCOL_VERSION,
  MSG_BROWSER,
  MSG_CELL_UPDATE,
  MSG_DIALOG,
  MSG_EDIT,
  MSG_FAIL,
  MSG_HELLO,
  MSG_INPUT,
  MSG_PROG,
  MSG_REGION,
  MSG_SESSION,
  MSG_SNAPSHOT,
  MSG_SPAWN,
  MSG_TEXT,
  MSG_UNSPAWN,
  MSG_WANT,
  MSG_WORLD,
  MSG_WORLD_META,
  PlayerFacing,
  PlayerFlags,
  RegionId,
  TextKind,
  type CellType,
  type CellUpdateMessage,
  type DialogMessage,
  type EditMessage,
  type HelloMessage,
  type InputMessage,
  type SessionMessage,
  type SnapshotMessage,
  type SpawnMessage,
  type Text,
  type BrowserRequestMessage,
  type BrowserReplyMessage,
  type Reason,
  type WorldMetaMessage,
  type Var,
  type ProgMessage,
  type WantMessage,
} from "../../../gen/packet.ts";
import type { Region } from "../world/terrain.ts";
import { FRAME_MAX_PAYLOAD_SIZE } from "./frame.ts";
import { varSize } from "./vars.ts";

const keySize = 32;
export const PROGRAM_HEADER_SIZE = 14;
export const PROGRAM_CHUNK_SIZE = FRAME_MAX_PAYLOAD_SIZE - PROGRAM_HEADER_SIZE;
const REGION_CODE_SIZE = 1024;
const PLAYER_NAME_MAX_BYTES =
  PLAYER_NAME_LENGTH + 1 + PLAYER_NAME_SUFFIX_LENGTH;

const packetNames: Readonly<Record<number, string>> = {
  [MSG_HELLO]: "Hello",
  [MSG_SESSION]: "Session",
  [MSG_SPAWN]: "Spawn",
  [MSG_UNSPAWN]: "Unspawn",
  [MSG_WORLD]: "World",
  [MSG_INPUT]: "Input",
  [MSG_TEXT]: "Text",
  [MSG_SNAPSHOT]: "Snapshot",
  [MSG_WANT]: "Want",
  [MSG_REGION]: "Region",
  [MSG_PROG]: "Prog",
  [MSG_BROWSER]: "Browser",
  [MSG_WORLD_META]: "WorldMeta",
  [MSG_DIALOG]: "Dialog",
  [MSG_EDIT]: "Edit",
  [MSG_CELL_UPDATE]: "CellUpdate",
  [MSG_FAIL]: "Fail",
};

export function packetName(type: number): string {
  return (
    packetNames[type] ?? `Unknown(0x${type.toString(16).padStart(2, "0")})`
  );
}

const isU32 = (value: number): boolean =>
  Number.isInteger(value) && value >= 0 && value <= 0xffffffff;

const isU16 = (value: number): boolean =>
  Number.isInteger(value) && value >= 0 && value <= 0xffff;

export class CodecError extends Schema.TaggedError<
  CodecError,
  { readonly brand: unique symbol }
>()("CodecError", {
  message: Schema.String,
}) {}

export function decodeHello(payload: Uint8Array): HelloMessage | null {
  if (payload.length !== 1 + keySize || payload[0] !== FRAME_PROTOCOL_VERSION) {
    return null;
  }

  return { version: payload[0], publicKey: payload.subarray(1) };
}

export function decodeBrowserRequest(
  payload: Uint8Array,
): BrowserRequestMessage | null {
  if (payload.length !== 2) {
    return null;
  }

  return { world: payload[0]! | (payload[1]! << 8) };
}

export function decodeWant(payload: Uint8Array): WantMessage | null {
  if (payload.length !== 2) {
    return null;
  }

  return { region: payload[0]! | (payload[1]! << 8) };
}

export function decodeInput(payload: Uint8Array): InputMessage | null {
  if (payload.length !== 5) {
    return null;
  }

  const facing = payload[4]!;
  if (facing >= PlayerFacing.COUNT) {
    return null;
  }

  return {
    x: payload[0]! | (payload[1]! << 8),
    y: payload[2]! | (payload[3]! << 8),
    facing: facing as PlayerFacing,
  };
}

export function decodeEdit(payload: Uint8Array): EditMessage | null {
  if (payload.length !== 1) {
    return null;
  }

  const action = payload[0]!;
  if (action !== EditAction.PLACE && action !== EditAction.BREAK) {
    return null;
  }

  return { action };
}

export function decodeSpawn(payload: Uint8Array): SpawnMessage | null {
  if (payload.length < 4) {
    return null;
  }

  const length = payload[2]! | (payload[3]! << 8);
  if (payload.length !== 4 + length) {
    return null;
  }

  return {
    world: payload[0]! | (payload[1]! << 8),
    name: { length, value: payload.subarray(4) },
  };
}

export function decodeDialog(payload: Uint8Array): DialogMessage | null {
  if (payload.length < 4) {
    return null;
  }

  const id = payload[0]!;
  if (
    id !== DialogId.PASSWORD &&
    id !== DialogId.CHAT &&
    id !== DialogId.FLAG
  ) {
    return null;
  }

  const result = payload[1]!;
  if (
    result !== DialogResult.FIRST &&
    result !== DialogResult.SECOND &&
    result !== DialogResult.CANCEL
  ) {
    return null;
  }

  const length = payload[2]! | (payload[3]! << 8);
  if (payload.length !== 4 + length) {
    return null;
  }

  if (id === DialogId.FLAG && length !== 0) {
    return null;
  }

  return { id, result, body: { length, value: payload.subarray(4) } };
}

export function decodeText(text: Text): string {
  return Buffer.from(text.value).toString();
}

export const encodeBrowserReply = Effect.fn("codec.encodeBrowserReply")(
  function* (message: BrowserReplyMessage) {
    if (
      message.worldCount !== message.counts.length ||
      message.rosterCount !== message.roster.length ||
      message.rosterCount > message.maxRoster
    ) {
      return yield* new CodecError({ message: "Invalid browser reply" });
    }

    const chunks: Buffer[] = [];
    const header = Buffer.alloc(2 + message.worldCount * 2 + 4);
    header.writeUInt16LE(message.worldCount, 0);

    let offset = 2;
    for (const count of message.counts) {
      header.writeUInt16LE(count, offset);
      offset += 2;
    }

    header.writeUInt16LE(message.maxRoster, offset);
    header.writeUInt16LE(message.rosterCount, offset + 2);
    chunks.push(header);

    for (const name of message.roster) {
      if (
        name.length !== name.value.length ||
        name.length > PLAYER_NAME_LENGTH + PLAYER_NAME_SUFFIX_LENGTH + 1
      ) {
        return yield* new CodecError({ message: "Invalid roster name" });
      }

      const length = Buffer.alloc(2);
      length.writeUInt16LE(name.length);
      chunks.push(length, Buffer.from(name.value));
    }

    return Buffer.concat(chunks);
  },
);

export const encodeText = Effect.fn("codec.encodeText")(function* (
  kind: TextKind,
  value: string,
) {
  const body = Buffer.from(value);
  const payload = Buffer.alloc(3 + body.length);
  payload.writeUInt8(kind, 0);
  payload.writeUInt16LE(body.length, 1);
  body.copy(payload, 3);
  return payload;
});

export const encodeFail = Effect.fn("codec.encodeFail")(function* (
  reason: Reason,
) {
  return Buffer.from([reason]);
});

export const encodeSnapshot = Effect.fn("codec.encodeSnapshot")(function* (
  message: SnapshotMessage,
) {
  const { self, occupied, records } = message;
  if (
    !Number.isInteger(self) ||
    self < 0 ||
    self > 15 ||
    !Number.isInteger(occupied) ||
    occupied < 0 ||
    occupied > 0xffff ||
    (occupied & (1 << self)) === 0
  ) {
    return yield* new CodecError({ message: "Invalid snapshot header" });
  }

  let expected = 0;
  for (let bits = occupied; bits !== 0; bits >>= 1) {
    expected += bits & 1;
  }

  if (records.length !== expected) {
    return yield* new CodecError({ message: "Snapshot record count mismatch" });
  }

  const payload = Buffer.alloc(
    3 + records.reduce((size, record) => size + 8 + record.name.length, 0),
  );
  payload.writeUInt8(self, 0);
  payload.writeUInt16LE(occupied, 1);
  let offset = 3;
  for (const record of records) {
    if (
      !Number.isInteger(record.x) ||
      record.x < 0 ||
      record.x > 0xffff ||
      !Number.isInteger(record.y) ||
      record.y < 0 ||
      record.y > 0xffff ||
      !Number.isInteger(record.facing) ||
      record.facing < 0 ||
      record.facing >= PlayerFacing.COUNT ||
      !Number.isInteger(record.flags) ||
      (record.flags & ~PlayerFlags.ALIVE) !== 0 ||
      record.name.length !== record.name.value.length ||
      record.name.length > PLAYER_NAME_MAX_BYTES ||
      record.name.value.some((byte) => byte < 0x20 || byte > 0x7e)
    ) {
      return yield* new CodecError({ message: "Invalid snapshot record" });
    }

    payload.writeUInt16LE(record.x, offset);
    payload.writeUInt16LE(record.y, offset + 2);
    payload.writeUInt8(record.facing, offset + 4);
    payload.writeUInt8(record.flags, offset + 5);
    payload.writeUInt16LE(record.name.length, offset + 6);
    payload.set(record.name.value, offset + 8);
    offset += 8 + record.name.length;
  }

  return payload;
});

export const encodeProg = Effect.fn("codec.encodeProg")(function* (
  message: ProgMessage,
) {
  if (
    message.chunkLength !== message.chunk.length ||
    message.chunkLength > PROGRAM_CHUNK_SIZE ||
    !isU32(message.instructions) ||
    !isU32(message.entry) ||
    !isU32(message.dataSize)
  ) {
    return yield* new CodecError({ message: "Invalid program chunk" });
  }

  const payload = Buffer.alloc(PROGRAM_HEADER_SIZE + message.chunkLength);
  payload.writeUInt32LE(message.instructions, 0);
  payload.writeUInt32LE(message.entry, 4);
  payload.writeUInt32LE(message.dataSize, 8);
  payload.writeUInt16LE(message.chunkLength, 12);
  payload.set(message.chunk, PROGRAM_HEADER_SIZE);
  return payload;
});

export const encodeRegion = Effect.fn("codec.encodeRegion")(function* (
  region: number,
  code: Uint8Array,
) {
  if (
    !Number.isInteger(region) ||
    region < 0 ||
    region > 0xffff ||
    code.length > REGION_CODE_SIZE
  ) {
    return yield* new CodecError({ message: "Invalid code region" });
  }

  const payload = Buffer.alloc(2 + code.length);
  payload.writeUInt16LE(region, 0);
  payload.set(code, 2);
  return payload;
});

export const encodeSession = Effect.fn("codec.encodeSession")(function* (
  message: SessionMessage,
) {
  if (message.serverKey.length !== keySize) {
    return yield* new CodecError({ message: "Invalid SESSION key" });
  }

  return Buffer.from(message.serverKey);
});

const cellBody = (
  id: number,
  flags: number,
  vars: readonly { readonly type: CellType; readonly value: Uint8Array }[],
): Buffer | null => {
  if (vars.length > 0xff) return null;

  const parts = [Buffer.from([id, flags, vars.length])];
  for (const variable of vars) {
    if (variable.value.length !== varSize[variable.type]) return null;
    parts.push(Buffer.from([variable.type]), Buffer.from(variable.value));
  }

  return Buffer.concat(parts);
};

export const encodeCellUpdate = Effect.fn("codec.encodeCellUpdate")(function* (
  message: CellUpdateMessage,
) {
  const body = cellBody(message.cell.id, message.cell.flags, message.cell.vars);
  if (
    !isU16(message.x) ||
    !isU16(message.y) ||
    !body ||
    message.cell.extraCount !== message.cell.vars.length
  ) {
    return yield* new CodecError({ message: "Invalid cell update" });
  }

  const payload = Buffer.alloc(4 + body.length);
  payload.writeUInt16LE(message.x, 0);
  payload.writeUInt16LE(message.y, 2);
  body.copy(payload, 4);
  return payload;
});

export const encodeWorldMeta = Effect.fn("codec.encodeWorldMeta")(function* (
  message: WorldMetaMessage,
) {
  if (
    message.regionCount !== message.regions.length ||
    message.regionCount > 0xff ||
    message.chunkSide === 0 ||
    message.spawnX > 0xffff ||
    message.spawnY > 0xffff
  ) {
    return yield* new CodecError({ message: "Invalid world metadata" });
  }

  const payload = Buffer.alloc(
    6 +
      message.regions.reduce(
        (size, region) => size + 11 + region.name.value.length,
        0,
      ),
  );
  payload.writeUInt8(message.chunkSide, 0);
  payload.writeUInt8(message.regionCount, 1);
  payload.writeUInt16LE(message.spawnX, 2);
  payload.writeUInt16LE(message.spawnY, 4);

  let offset = 6;
  for (const region of message.regions) {
    if (
      (region.regionId !== RegionId.ISLAND &&
        region.regionId !== RegionId.CONCORDANCE) ||
      region.name.length !== region.name.value.length ||
      region.name.length > 0xffff ||
      region.width === 0 ||
      region.height === 0 ||
      region.baseX + region.width > 0x10000 ||
      region.baseY + region.height > 0x10000
    ) {
      return yield* new CodecError({ message: "Invalid world region" });
    }

    payload.writeUInt8(region.regionId, offset);
    payload.writeUInt16LE(region.name.length, offset + 1);
    Buffer.from(region.name.value).copy(payload, offset + 3);
    offset += 3 + region.name.length;
    payload.writeUInt16LE(region.width, offset);
    payload.writeUInt16LE(region.height, offset + 2);
    payload.writeUInt16LE(region.baseX, offset + 4);
    payload.writeUInt16LE(region.baseY, offset + 6);
    offset += 8;
  }

  return payload;
});

export const encodeWorldChunk = Effect.fn("codec.encodeWorldChunk")(function* (
  index: number,
  x0: number,
  y0: number,
  region: Region,
  chunkSide: number,
) {
  if (
    index > 0xffff ||
    x0 < 0 ||
    y0 < 0 ||
    x0 + chunkSide > region.meta.width ||
    y0 + chunkSide > region.meta.height
  ) {
    return yield* new CodecError({ message: "Invalid world chunk" });
  }

  const parts: Buffer[] = [];
  let runBody: Buffer | null = null;
  let runLength = 0;
  let runId = 0;
  let runFlags = 0;
  let runVars: readonly Var[] = [];

  const close = () => {
    if (runLength === 0 || !runBody) return;
    parts.push(Buffer.from([runLength === 256 ? 0 : runLength]), runBody);
    runLength = 0;
  };

  for (let y = y0; y < y0 + chunkSide; y++) {
    for (let x = x0; x < x0 + chunkSide; x++) {
      const at = y * region.meta.width + x;
      const { id, flags, vars } = region.cells[at]!;

      if (
        runLength > 0 &&
        (id !== runId || flags !== runFlags || vars !== runVars)
      ) {
        close();
      }

      if (runLength === 0) {
        const body = cellBody(id, flags, vars);
        if (!body) {
          return yield* new CodecError({ message: "Invalid cell vars" });
        }
        runBody = body;
        runId = id;
        runFlags = flags;
        runVars = vars;
      }

      runLength += 1;
      if (runLength === 256) close();
    }
  }
  close();

  const header = Buffer.alloc(2);
  header.writeUInt16LE(index, 0);
  return Buffer.concat([header, ...parts]);
});
