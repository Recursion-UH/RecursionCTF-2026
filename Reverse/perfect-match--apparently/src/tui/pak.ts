import { Array, Effect, Option, Schema } from "effect";
import { ArchiveError } from "./errors.ts";
import { parseStory } from "./story.ts";
import { PakEntry, PakSeal } from "./types.ts";

const SECTOR = 2048;
const LABEL_MAX = 16;
const HEADER = 12;
const ENTRY = 32;

export class Pak extends Schema.Class<Pak>("Pak")({
  bytes: Schema.Uint8Array,
  seal: Schema.Option(PakSeal),
  entries: Schema.Array(PakEntry),
}) {
  get sealed() {
    return Option.isSome(this.seal);
  }

  readonly raw = Effect.fn("Pak.raw")(
    (entry: PakEntry): Effect.Effect<Buffer, ArchiveError> => {
      const start = entry.offset * SECTOR;
      const end = start + entry.size;
      return start < 0 || end < start || end > this.bytes.length
        ? Effect.fail(
            new ArchiveError({ message: `${entry.name} is truncated.` }),
          )
        : Effect.succeed(
            Buffer.from(
              this.bytes.buffer,
              this.bytes.byteOffset + start,
              entry.size,
            ),
          );
    },
  );
}

export const parse = Effect.fn("parse")(function* (bytes: Uint8Array) {
  const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  if (buf.length < HEADER || buf.toString("latin1", 0, 4) !== "PAK4") {
    return yield* new ArchiveError({ message: "Not a PAK4 archive." });
  }

  const flags = buf.readUInt32LE(4);
  const count = buf.readUInt32LE(8);
  if (buf.length < HEADER + count * ENTRY) {
    return yield* new ArchiveError({ message: "Truncated PAK4 directory." });
  }

  const entries =
    count === 0
      ? []
      : Array.makeBy(count, (i) => {
          const at = HEADER + i * ENTRY;
          const label = buf.toString("latin1", at + 16, at + 16 + LABEL_MAX);
          const nul = label.indexOf("\u0000");
          return new PakEntry({
            name: nul === -1 ? label : label.slice(0, nul),
            offset: buf.readUInt32LE(at + 8),
            size: buf.readUInt32LE(at + 12),
          });
        });

  const archive = new Pak({ bytes: buf, seal: Option.none(), entries });
  if ((flags & 1) === 0) {
    return archive;
  }

  const first = Array.head(entries);
  if (Option.isNone(first)) {
    return yield* new ArchiveError({ message: "Sealed archive has no seal." });
  }

  const slot = yield* archive.raw(first.value);
  if (slot.length < 16) {
    return yield* new ArchiveError({ message: "Archive seal is truncated." });
  }

  const seal = Option.some(
    new PakSeal({
      product: slot.readUInt32LE(0),
      revision: slot.readUInt32LE(4),
      reqMask: slot.readUInt32LE(8),
      edition: slot.readUInt32LE(12),
    }),
  );
  return new Pak({ bytes: buf, seal, entries });
});

export const storyFromArchive = Effect.fn("storyFromArchive")(function* (
  pak: Pak,
) {
  const entry = Array.findFirst(
    pak.entries,
    ({ name }) => name === "story.json",
  );

  if (Option.isNone(entry)) {
    return yield* new ArchiveError({ message: "story.json is missing." });
  }

  const raw = yield* pak.raw(entry.value);
  return yield* parseStory(raw.toString("utf8"));
});
