import { Context, Effect, Layer } from "effect";
import { MSG_PROG } from "../../../gen/packet.ts";
import { PROGRAM_CHUNK_SIZE, encodeProg } from "../protocol/messages.ts";
import { Sessions, type SendError } from "../session/sessions.ts";
import type { PeerId } from "../transport.ts";
import { Program } from "./program.ts";
import { BOX_SIZE, KEY_SIZE, puzzleMask } from "./puzzle.ts";
import { Puzzles } from "./puzzles.ts";

export class ProgramUploader extends Context.Service<
  ProgramUploader,
  {
    readonly send: (
      peer: PeerId,
      challenge: bigint,
    ) => Effect.Effect<void, SendError>;
  }
>()("@app/ProgramUploader") {
  static readonly layer = Layer.effect(
    ProgramUploader,
    Effect.gen(function* () {
      const sessions = yield* Sessions;
      const program = yield* Program;
      const puzzles = yield* Puzzles;

      const send = Effect.fn("ProgramUploader.send")(function* (
        peer: PeerId,
        challenge: bigint,
      ) {
        const puzzle = yield* puzzles.issue(peer, challenge);
        const total = program.data.length;

        yield* Effect.logDebug("Password", {
          password: yield* puzzles.derive(peer).pipe(Effect.map((password) => password!.toString("hex")))
        })

        if (
          program.keysAddress < 0 ||
          program.keysAddress + KEY_SIZE > total ||
          program.boxAddress < 0 ||
          program.boxAddress + BOX_SIZE > total
        ) {
          throw new RangeError("Puzzle tables exceed game data");
        }

        for (let offset = 0; offset < total; offset += PROGRAM_CHUNK_SIZE) {
          const end = Math.min(offset + PROGRAM_CHUNK_SIZE, total);
          const chunk = Buffer.from(program.data.subarray(offset, end));

          for (let i = 0; i < 6; i++) {
            const address = program.keysAddress + i * 4;
            const masked =
              (puzzle.keys.readUInt32LE(i * 4) ^
                puzzleMask(puzzle.challenge, address, 0)) >>>
              0;

            for (let k = 0; k < 4; k++) {
              const at = address + k;
              if (at >= offset && at < end) {
                chunk[at - offset] = (masked >>> (8 * k)) & 0xff;
              }
            }
          }

          const boxStart = Math.max(offset, program.boxAddress);
          const boxEnd = Math.min(end, program.boxAddress + BOX_SIZE);

          for (let at = boxStart; at < boxEnd; at++) {
            chunk[at - offset] =
              puzzle.box[at - program.boxAddress]! ^
              (puzzleMask(puzzle.challenge, at, 1) & 255);
          }

          const payload = yield* encodeProg({
            instructions: program.instructions,
            entry: program.entry,
            dataSize: total,
            chunkLength: chunk.length,
            chunk,
          });
          yield* sessions.send(peer, MSG_PROG, payload);
        }
      });

      return { send };
    }),
  );
}
