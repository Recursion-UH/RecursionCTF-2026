import { randomBytes } from "node:crypto";
import { Context, Effect, Layer } from "effect";
import type { Cell } from "../../../gen/packet.ts";
import { type WorldData, generateWorld } from "./terrain.ts";
import { WORLD_COUNT } from "./constants.ts";
import { editCell, type Position } from "./edits.ts";

const seedOf = (bytes: Uint8Array): Uint32Array => {
  const view = Buffer.from(bytes);
  const seeds = new Uint32Array(view.length / 4);
  for (let index = 0; index < seeds.length; index++) {
    seeds[index] = view.readUInt32LE(index * 4);
  }
  return seeds;
};

export class WorldCatalog extends Context.Service<
  WorldCatalog,
  {
    readonly get: (world: number) => Effect.Effect<WorldData | null>;
    readonly edit: (
      world: number,
      x: number,
      y: number,
      action: number,
      occupied: readonly Position[],
    ) => Effect.Effect<Cell | null>;
  }
>()("@app/WorldCatalog") {
  static readonly layer = Layer.sync(WorldCatalog, () => {
    const seeds = Array.from({ length: WORLD_COUNT }, () =>
      seedOf(randomBytes(16)),
    );
    const challenges = Array.from({ length: WORLD_COUNT }, () =>
      randomBytes(8).readBigUInt64LE(0),
    );
    const cache = new Map<number, WorldData>();

    const get = Effect.fn("WorldCatalog.get")(function* (world: number) {
      if (!Number.isInteger(world) || world < 0 || world >= WORLD_COUNT) {
        return null;
      }

      const cached = cache.get(world);
      if (cached) {
        return cached;
      }

      const worldData = generateWorld(seeds[world]!, challenges[world]!);
      cache.set(world, worldData);
      return worldData;
    });

    const edit = Effect.fn("WorldCatalog.edit")(function* (
      world: number,
      x: number,
      y: number,
      action: number,
      occupied: readonly Position[],
    ) {
      const data = yield* get(world);
      return data ? editCell(data, x, y, action, occupied) : null;
    });

    return { get, edit };
  });
}
