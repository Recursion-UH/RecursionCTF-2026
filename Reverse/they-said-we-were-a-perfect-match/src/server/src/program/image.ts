import { Schema } from "effect";

const HEADER_SIZE = 16;
const PROGRAM_MAGIC = 0x31434d50;
const HOST_MEMORY_BASE = 0xe000;

export const INSTRUCTION_SIZE = 8;
export const REGION_INSTRUCTIONS = 128;
const MAX_INSTRUCTIONS = REGION_INSTRUCTIONS * 128;

export class ProgramError extends Schema.TaggedError<
  ProgramError,
  { readonly brand: unique symbol }
>()("ProgramError", {
  message: Schema.String,
}) {}

export interface ProgramImage {
  readonly instructions: number;
  readonly entry: number;
  readonly code: Uint8Array;
  readonly data: Uint8Array;
}

export function parseProgram(blob: Uint8Array): ProgramImage {
  if (blob.length < HEADER_SIZE) {
    throw new ProgramError({
      message: "Program image is shorter than its header",
    });
  }

  const view = Buffer.from(blob);
  if (view.readUInt32LE(0) !== PROGRAM_MAGIC) {
    throw new ProgramError({ message: "Program image magic does not match" });
  }

  const instructions = view.readUInt32LE(4);
  const entry = view.readUInt32LE(8);
  const dataSize = view.readUInt32LE(12);
  const codeEnd = HEADER_SIZE + instructions * INSTRUCTION_SIZE;

  if (instructions === 0 || instructions > MAX_INSTRUCTIONS) {
    throw new ProgramError({
      message: `Program image has ${instructions} instructions`,
    });
  }

  if (entry >= instructions) {
    throw new ProgramError({
      message: "Program entry point is outside the code",
    });
  }

  if (dataSize > HOST_MEMORY_BASE) {
    throw new ProgramError({
      message: `Program data size ${dataSize} exceeds host memory`,
    });
  }

  if (view.length !== codeEnd + dataSize) {
    throw new ProgramError({
      message: "Program image size does not match its header",
    });
  }

  return {
    instructions,
    entry,
    code: view.subarray(HEADER_SIZE, codeEnd),
    data: view.subarray(codeEnd),
  };
}
