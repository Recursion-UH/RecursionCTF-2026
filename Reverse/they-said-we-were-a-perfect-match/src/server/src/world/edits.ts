import {
  CellFlags,
  EditAction,
  MaterialId,
  PlayerFacing,
  RegionId,
  type Cell,
} from "../../../gen/packet.ts";
import { NO_VARS, SOLID_BREAKABLE } from "./grid.ts";
import type { Region, WorldData } from "./terrain.ts";

export interface Position {
  readonly x: number;
  readonly y: number;
}

const STEPS: Readonly<Record<number, readonly [number, number]>> = {
  [PlayerFacing.UP]: [0, -1],
  [PlayerFacing.RIGHT]: [1, 0],
  [PlayerFacing.DOWN]: [0, 1],
  [PlayerFacing.LEFT]: [-1, 0],
  [PlayerFacing.UP_LEFT]: [-1, -1],
  [PlayerFacing.UP_RIGHT]: [1, -1],
  [PlayerFacing.DOWN_RIGHT]: [1, 1],
  [PlayerFacing.DOWN_LEFT]: [-1, 1],
};

export const targetOf = (
  x: number,
  y: number,
  facing: number,
): Position | null => {
  const step = STEPS[facing];
  return step ? { x: x + step[0], y: y + step[1] } : null;
};

const regionAt = (
  world: WorldData,
  x: number,
  y: number,
): { region: Region; localX: number; localY: number } | null => {
  for (const region of world.regions) {
    const localX = x - region.meta.baseX;
    const localY = y - region.meta.baseY;
    if (
      localX >= 0 &&
      localY >= 0 &&
      localX < region.meta.width &&
      localY < region.meta.height
    ) {
      return { region, localX, localY };
    }
  }

  return null;
};

const protectedAt = (
  world: WorldData,
  region: Region,
  x: number,
  y: number,
  localX: number,
  localY: number,
): boolean =>
  region.meta.regionId === RegionId.CONCORDANCE ||
  localX === 0 ||
  localY === 0 ||
  localX === region.meta.width - 1 ||
  localY === region.meta.height - 1 ||
  (x === world.meta.spawnX && y === world.meta.spawnY);

export const editCell = (
  world: WorldData,
  x: number,
  y: number,
  action: number,
  occupied: readonly Position[],
): Cell | null => {
  const at = regionAt(world, x, y);
  if (!at || protectedAt(world, at.region, x, y, at.localX, at.localY)) {
    return null;
  }

  const index = at.localY * at.region.meta.width + at.localX;
  const cell = at.region.cells[index]!;
  if (cell.id === MaterialId.DOOR) {
    return null;
  }

  if (action === EditAction.PLACE) {
    if (cell.flags & CellFlags.SOLID) {
      return null;
    }

    if (occupied.some((player) => player.x === x && player.y === y)) {
      return null;
    }

    at.region.cells[index] = {
      id: MaterialId.DIRT,
      flags: SOLID_BREAKABLE,
      extraCount: 0,
      vars: NO_VARS,
    };
    return at.region.cells[index]!;
  }

  if (action !== EditAction.BREAK || !(cell.flags & CellFlags.BREAKABLE)) {
    return null;
  }

  at.region.cells[index] = {
    id: MaterialId.GRASS,
    flags: CellFlags.NONE,
    extraCount: 0,
    vars: NO_VARS,
  };
  return at.region.cells[index]!;
};
