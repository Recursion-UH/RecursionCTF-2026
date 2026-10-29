import { CellType, type Var } from "../../../gen/packet.ts";

export const varSize: Record<CellType, number> = {
  [CellType.U8]: 1,
  [CellType.U16]: 2,
  [CellType.U32]: 4,
  [CellType.U64]: 8,
};

const make = (type: CellType, value: number | bigint): Var => {
  const bytes = Buffer.alloc(varSize[type]);

  if (type === CellType.U64) {
    bytes.writeBigUInt64LE(BigInt(value));
  } else {
    bytes.writeUIntLE(Number(value), 0, varSize[type]);
  }

  return { type, value: bytes };
};

export const u8Var = (value: number): Var => make(CellType.U8, value);
export const u16Var = (value: number): Var => make(CellType.U16, value);
export const u32Var = (value: number): Var => make(CellType.U32, value);
export const u64Var = (value: bigint): Var => make(CellType.U64, value);

export const readVar = (variable: Var): number | bigint => {
  const bytes = Buffer.from(variable.value);

  if (variable.type === CellType.U64) {
    return bytes.readBigUInt64LE(0);
  }

  return bytes.readUIntLE(0, varSize[variable.type]);
};
