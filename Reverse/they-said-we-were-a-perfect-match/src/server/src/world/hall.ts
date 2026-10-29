import {
  CellFlags,
  MaterialId,
  RegionId,
  type RegionMeta,
} from "../../../gen/packet.ts";
import { Rng } from "../utils.ts";
import { carve, NO_VARS, placeDoor, type MutableCell } from "./grid.ts";

export const CONCORDANCE_WIDTH = 64;
export const CONCORDANCE_HEIGHT = 64;
export const CONCORDANCE_BASE = 4096;

export interface BuiltHall {
  readonly meta: RegionMeta;
  readonly cells: MutableCell[];
  readonly arrivalX: number;
  readonly arrivalY: number;
  readonly exitDoor: MutableCell;
}

export const buildHall = (seed: Uint32Array): BuiltHall => {
  const width = CONCORDANCE_WIDTH;
  const height = CONCORDANCE_HEIGHT;
  const cells = Array.from({ length: width * height }, (): MutableCell => ({
    id: MaterialId.STONE,
    flags: CellFlags.SOLID,
    extraCount: 0,
    vars: NO_VARS,
  }));
  const cx = Math.trunc(width / 2);
  const cy = Math.trunc(height / 2);
  const radius = Math.trunc(Math.min(width, height) * 0.25);
  const rng = new Rng(seed);

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const d2 = dx * dx + dy * dy;
      const cell = cells[y * width + x]!;

      if (d2 <= radius * radius) {
        cell.id = MaterialId.CARPET;
        cell.flags = CellFlags.NONE;
      } else if (
        d2 <= (radius + 2) * (radius + 2) &&
        d2 >= (radius - 1) * (radius - 1)
      ) {
        cell.id = MaterialId.INLAY;
        cell.flags = CellFlags.NONE;
      }
    }
  }

  const columnRadius = Math.trunc(radius * 0.7);
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const x = cx + Math.round(Math.cos(angle) * columnRadius);
    const y = cy + Math.round(Math.sin(angle) * columnRadius);

    for (const py of [y, y + 1]) {
      if (py < 1 || py >= height - 1) {
        continue;
      }

      const cell = cells[py * width + x]!;
      cell.id = MaterialId.MONUMENT;
      cell.flags = CellFlags.SOLID;
    }
  }

  const reach = radius + Math.trunc(radius / 2) + 4;
  for (const [signX, signY] of [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ] as const) {
    const tx = cx + signX * reach;
    const ty = cy + signY * reach;
    carve(cells, cx, cy, tx, ty, width, height);
    placeDoor(cells, ty * width + tx);
  }

  const exitX = cx;
  const exitY = height - 4;

  for (let y = cy; y <= exitY; y++) {
    for (let x = exitX - 1; x <= exitX + 1; x++) {
      const cell = cells[y * width + x]!;
      cell.id = MaterialId.CARPET;
      cell.flags = CellFlags.NONE;
    }
  }

  const exitDoor = placeDoor(cells, exitY * width + exitX);

  for (const cell of cells) {
    if (cell.id !== MaterialId.STONE || rng.next() % 9 !== 0) {
      continue;
    }

    cell.id = MaterialId.DIRT;
  }

  return {
    meta: {
      regionId: RegionId.CONCORDANCE,
      name: { length: 11, value: Buffer.from("Concordance") },
      width,
      height,
      baseX: CONCORDANCE_BASE,
      baseY: CONCORDANCE_BASE,
    },
    cells,
    arrivalX: cx,
    arrivalY: cy,
    exitDoor,
  };
};
