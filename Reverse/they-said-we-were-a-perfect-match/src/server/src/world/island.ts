import { MaterialId, RegionId, type RegionMeta } from "../../../gen/packet.ts";
import { Field, Rng, lattice, offset } from "../utils.ts";
import {
  blankCell,
  farthestGrass,
  flood,
  placeDoor,
  smoothRock,
  SOLID_BREAKABLE,
  smoothWater,
  walkable,
  type MutableCell,
} from "./grid.ts";

export const WORLD_WIDTH = 128;
export const WORLD_HEIGHT = 128;

export interface BuiltIsland {
  readonly meta: RegionMeta;
  readonly cells: MutableCell[];
  readonly spawnX: number;
  readonly spawnY: number;
  readonly enterDoor: MutableCell;
}

export const buildIsland = (seed: Uint32Array): BuiltIsland => {
  const width = WORLD_WIDTH;
  const height = WORLD_HEIGHT;
  const cells = Array.from({ length: width * height }, blankCell);
  const rng = new Rng(seed);
  const fields = {
    edge: new Field(rng),
    warp: new Field(rng),
    warp2: new Field(rng),
    height: new Field(rng),
    height2: new Field(rng),
    rock: new Field(rng),
  };

  let sx = Math.trunc(width / 2);
  let sy = Math.trunc(height / 2);
  const edgeBase = Math.trunc(width * 0.36);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cell = cells[y * width + x]!;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        cell.id = MaterialId.WATER;
        continue;
      }

      const wx = x + offset(fields.warp, 4, x, y, 7, width);
      const wy = y + offset(fields.warp2, 4, x, y, 7, width);
      const dx = wx - sx;
      const dy = wy - sy;
      const edgeR =
        edgeBase +
        offset(fields.edge, 4, x, y, 9, width) +
        offset(fields.warp2, 2, x, y, 5, width) +
        offset(fields.rock, 1, x, y, 3, width);
      const d2 = dx * dx + dy * dy;

      if (d2 > edgeR * edgeR) {
        cell.id = MaterialId.WATER;
        continue;
      }

      if (d2 > (edgeR - 2) * (edgeR - 2)) {
        cell.id = MaterialId.GRASS;
        continue;
      }

      if ((x - sx) * (x - sx) + (y - sy) * (y - sy) <= 14 * 14) {
        cell.id = MaterialId.GRASS;
        continue;
      }

      const water = Math.trunc(
        (2 * lattice(fields.height, 2, x, y, width) +
          lattice(fields.height2, 1, x + 17, y + 29, width)) /
          3,
      );
      if (water < 42) {
        cell.id = MaterialId.WATER;
        continue;
      }

      const rock = lattice(
        fields.rock,
        2,
        x + offset(fields.warp2, 4, x, y, 5, width),
        y + offset(fields.warp, 4, x, y, 5, width),
        width,
      );

      if (rock > 208) {
        cell.id = MaterialId.STONE;
        cell.flags = SOLID_BREAKABLE;
      } else if (rock > 190) {
        cell.id = MaterialId.DIRT;
        cell.flags = SOLID_BREAKABLE;
      } else {
        cell.id = MaterialId.GRASS;
      }
    }
  }

  smoothRock(cells, width, height);
  smoothWater(cells, width, height);

  const dist = new Int32Array(width * height);
  const queue = new Int32Array(width * height);
  const reach = flood(cells, sx, sy, width, height, dist, queue);

  if (reach < (width * height) / 8) {
    const scan = new Int32Array(width * height);
    const seen = new Uint8Array(width * height);

    let best = reach;
    let pick = sy * width + sx;

    for (let i = 0; i < dist.length; i++) {
      const x = i % width;
      const y = Math.trunc(i / width);

      if (dist[i]! >= 0 || seen[i] || !walkable(cells, x, y, width, height)) {
        continue;
      }

      const size = flood(cells, x, y, width, height, scan, queue, seen);
      if (size > best) {
        best = size;
        pick = i;
      }
    }

    if (best > reach) {
      flood(
        cells,
        pick % width,
        Math.trunc(pick / width),
        width,
        height,
        dist,
        queue,
      );
      let nearest = -1;
      let nearDistance = width * width;
      for (let i = 0; i < dist.length; i++) {
        if (dist[i]! < 0) {
          continue;
        }

        const ddx = (i % width) - sx;
        const ddy = Math.trunc(i / width) - sy;
        const d2 = ddx * ddx + ddy * ddy;

        if (d2 < nearDistance) {
          nearDistance = d2;
          nearest = i;
        }
      }

      if (nearest >= 0) {
        sx = nearest % width;
        sy = Math.trunc(nearest / width);
      }

      flood(cells, sx, sy, width, height, dist, queue);
    }
  }

  let doorIndex = farthestGrass(cells, dist);
  if (doorIndex < 0) {
    doorIndex = sy * width + sx;
  }

  const enterDoor = placeDoor(cells, doorIndex);
  // const enterDoor = placeDoor(cells, sx * width + sy);

  return {
    meta: {
      regionId: RegionId.ISLAND,
      name: { length: 6, value: Buffer.from("Island") },
      width,
      height,
      baseX: 0,
      baseY: 0,
    },
    cells,
    spawnX: sx,
    spawnY: sy,
    enterDoor,
  };
};
