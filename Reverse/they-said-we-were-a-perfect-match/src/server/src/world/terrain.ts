import {
  DOOR_KIND_NORMAL,
  DOOR_KIND_PASSWORD,
  type RegionMeta,
  type WorldMetaMessage,
} from "../../../gen/packet.ts";
import { u8Var, u16Var, u32Var } from "../protocol/vars.ts";
import { type MutableCell } from "./grid.ts";
import { buildHall, CONCORDANCE_BASE } from "./hall.ts";
import { buildIsland } from "./island.ts";

export const WORLD_CHUNK_SIDE = 16;

export interface Region {
  readonly meta: RegionMeta;
  readonly cells: MutableCell[];
}

export interface WorldData {
  readonly meta: WorldMetaMessage;
  readonly challenge: bigint;
  readonly regions: readonly Region[];
}

const position = (index: number, width: number): readonly [number, number] => [
  index % width,
  Math.trunc(index / width),
];

const positionOf = (
  cells: readonly MutableCell[],
  width: number,
  cell: MutableCell,
): readonly [number, number] => position(cells.indexOf(cell), width);

const setDoor = (
  cell: MutableCell,
  kind: number,
  x: number,
  y: number,
  challenge: bigint,
): void => {
  cell.vars = [
    u8Var(kind),
    u16Var(x),
    u16Var(y),
    u32Var(Number(BigInt.asUintN(32, challenge))),
    u32Var(Number(BigInt.asUintN(32, challenge >> 32n))),
  ];
  cell.extraCount = cell.vars.length;
};

export const generateWorld = (seed: Uint32Array, challenge = 0n): WorldData => {
  const island = buildIsland(seed);
  const hall = buildHall(seed);

  const [doorX, doorY] = positionOf(
    island.cells,
    island.meta.width,
    island.enterDoor,
  );

  const [exitDoorX, exitDoorY] = positionOf(
    hall.cells,
    hall.meta.width,
    hall.exitDoor,
  );

  setDoor(
    island.enterDoor,
    DOOR_KIND_PASSWORD,
    hall.meta.baseX + exitDoorX,
    hall.meta.baseY + exitDoorY,
    challenge,
  );

  setDoor(
    hall.exitDoor,
    DOOR_KIND_NORMAL,
    island.meta.baseX + doorX,
    island.meta.baseY + doorY,
    0n,
  );

  const regions: readonly Region[] = [island, hall];

  return {
    meta: {
      chunkSide: WORLD_CHUNK_SIDE,
      regionCount: regions.length,
      spawnX: island.meta.baseX + island.spawnX,
      spawnY: island.meta.baseY + island.spawnY,
      regions: regions.map((region) => region.meta),
    },
    challenge: BigInt.asUintN(64, challenge),
    regions,
  };
};
