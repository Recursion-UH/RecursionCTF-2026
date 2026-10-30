import { Context, Effect, Layer } from "effect";
import {
  GAME_BINARY,
  GAME_BOX_ADDR,
  GAME_KEYS_ADDR,
} from "../../../gen/game.ts";
import {
  INSTRUCTION_SIZE,
  ProgramError,
  REGION_INSTRUCTIONS,
  parseProgram,
} from "./image.ts";
import { BOX_SIZE, KEY_SIZE } from "./puzzle.ts";

export class Program extends Context.Service<
  Program,
  {
    readonly instructions: number;
    readonly entry: number;
    readonly data: Uint8Array;
    readonly keysAddress: number;
    readonly boxAddress: number;
    readonly regionCount: number;
    readonly region: (index: number) => Uint8Array | null;
  }
>()("@app/Program") {
  static readonly layer = Layer.effect(
    Program,
    Effect.gen(function* () {
      const image = yield* Effect.try({
        try: () => {
          const image = parseProgram(GAME_BINARY);
          if (
            GAME_KEYS_ADDR + KEY_SIZE > image.data.length ||
            GAME_BOX_ADDR + BOX_SIZE > image.data.length
          ) {
            throw new ProgramError({
              message: "Program data has no room for the puzzle tables",
            });
          }

          return image;
        },
        catch: (error) =>
          error instanceof ProgramError
            ? error
            : new ProgramError({ message: String(error) }),
      }).pipe(Effect.orDie);

      return {
        instructions: image.instructions,
        entry: image.entry,
        data: image.data,
        keysAddress: GAME_KEYS_ADDR,
        boxAddress: GAME_BOX_ADDR,
        regionCount: Math.ceil(image.instructions / REGION_INSTRUCTIONS),
        region: (index: number) => {
          const start = index * REGION_INSTRUCTIONS;
          if (
            !Number.isInteger(index) ||
            start < 0 ||
            start >= image.instructions
          ) {
            return null;
          }

          const count = Math.min(
            REGION_INSTRUCTIONS,
            image.instructions - start,
          );

          return image.code.subarray(
            start * INSTRUCTION_SIZE,
            (start + count) * INSTRUCTION_SIZE,
          );
        },
      } as const;
    }),
  );
}
