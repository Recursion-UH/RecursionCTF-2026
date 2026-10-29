import {
  CellFlags,
  MaterialId,
  type Cell,
  type Var,
} from "../../../gen/packet.ts";

export type MutableCell = { -readonly [Key in keyof Cell]: Cell[Key] };

type Change = {
  readonly index: number;
  readonly id: MaterialId;
  readonly flags: CellFlags;
};

export const NO_VARS: readonly Var[] = [];

export const SOLID_BREAKABLE: CellFlags = CellFlags.SOLID | CellFlags.BREAKABLE;

export const blankCell = (): MutableCell => ({
  id: MaterialId.AIR,
  flags: CellFlags.NONE,
  extraCount: 0,
  vars: NO_VARS,
});

export const solid = (cells: readonly MutableCell[], index: number): number =>
  cells[index]!.flags & CellFlags.SOLID ? 1 : 0;

export const walkable = (
  cells: readonly Cell[],
  x: number,
  y: number,
  width: number,
  height: number,
): boolean => {
  if (x < 1 || y < 1 || x >= width - 1 || y >= height - 1) {
    return false;
  }

  const cell = cells[y * width + x]!;
  return !(cell.flags & CellFlags.SOLID) && cell.id !== MaterialId.WATER;
};

export const flood = (
  cells: readonly MutableCell[],
  startX: number,
  startY: number,
  width: number,
  height: number,
  dist: Int32Array,
  queue: Int32Array,
  seen?: Uint8Array,
): number => {
  dist.fill(-1);
  if (!walkable(cells, startX, startY, width, height)) {
    return 0;
  }

  let head = 0;
  let tail = 0;

  dist[startY * width + startX] = 0;

  if (seen) {
    seen[startY * width + startX] = 1;
  }

  queue[tail++] = startY * width + startX;

  while (head < tail) {
    const index = queue[head++]!;
    const x = index % width;
    const y = Math.trunc(index / width);

    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx;
      const ny = y + dy;

      if (!walkable(cells, nx, ny, width, height)) {
        continue;
      }

      const next = ny * width + nx;
      if (dist[next]! >= 0) {
        continue;
      }

      dist[next] = dist[index]! + 1;
      if (seen) {
        seen[next] = 1;
      }

      queue[tail++] = next;
    }
  }

  return tail;
};

export const smoothRock = (
  cells: MutableCell[],
  width: number,
  height: number,
): void => {
  for (let pass = 0; pass < 2; pass++) {
    const changes: Change[] = [];

    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        if (cells[i]!.id === MaterialId.WATER) {
          continue;
        }

        const isSolid = solid(cells, i);
        let near = 0;

        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx !== 0 || dy !== 0) near += solid(cells, i + dy * width + dx);
          }
        }

        if (isSolid && near <= 1) {
          changes.push({
            index: i,
            id: MaterialId.GRASS,
            flags: CellFlags.NONE,
          });
        } else if (!isSolid && near >= 7) {
          changes.push({
            index: i,
            id: MaterialId.STONE,
            flags: SOLID_BREAKABLE,
          });
        }
      }
    }

    for (const change of changes) {
      const cell = cells[change.index]!;
      cell.id = change.id;
      cell.flags = change.flags;
    }
  }
};

export const smoothWater = (
  cells: MutableCell[],
  width: number,
  height: number,
): void => {
  const changes: number[] = [];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      if (cells[i]!.id !== MaterialId.WATER) {
        continue;
      }

      let near = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (
            (dx !== 0 || dy !== 0) &&
            cells[i + dy * width + dx]!.id === MaterialId.WATER
          )
            near++;
        }
      }

      if (near <= 2) {
        changes.push(i);
      }
    }
  }

  for (const index of changes) {
    cells[index]!.id = MaterialId.GRASS;
  }
};

export const farthestGrass = (
  cells: readonly MutableCell[],
  dist: Int32Array,
): number => {
  let best = -1;
  let bestDistance = -1;

  for (let i = 0; i < dist.length; i++) {
    if (dist[i]! < 0 || cells[i]!.id !== MaterialId.GRASS) {
      continue;
    }

    if (dist[i]! > bestDistance) {
      bestDistance = dist[i]!;
      best = i;
    }
  }

  return best;
};

export const carve = (
  cells: MutableCell[],
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  width: number,
  height: number,
): void => {
  let x = fromX;
  let y = fromY;
  for (let step = 0; step < width + height; step++) {
    for (let dy = 0; dy <= 1; dy++) {
      for (let dx = 0; dx <= 1; dx++) {
        const px = x + dx;
        const py = y + dy;
        if (px < 1 || py < 1 || px >= width - 1 || py >= height - 1) continue;
        const cell = cells[py * width + px]!;
        cell.id = MaterialId.GALLERY;
        cell.flags = CellFlags.NONE;
      }
    }

    if (x === toX && y === toY) {
      break;
    }

    if (x !== toX) {
      x += x < toX ? 1 : -1;
    } else {
      y += y < toY ? 1 : -1;
    }
  }
};

export const placeDoor = (cells: MutableCell[], index: number): MutableCell => {
  const cell = cells[index]!;
  cell.id = MaterialId.DOOR;
  cell.flags = CellFlags.NONE;
  return cell;
};
