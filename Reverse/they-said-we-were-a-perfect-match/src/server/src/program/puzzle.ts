import { randomBytes, randomInt } from "node:crypto";

export const PROOF_SIZE = 8;
export const KEY_SIZE = 24;
export const BOX_SIZE = 256;

const ROUNDS = 16;

export interface Puzzle {
  readonly challenge: bigint;
  readonly keys: Buffer;
  readonly box: Uint8Array;
}

const rotl = (value: number, shift: number): number => {
  shift &= 31;
  return ((value << shift) | (value >>> ((32 - shift) & 31))) >>> 0;
};

// Feistel round keyed by one of the six round keys and the shuffled box.
const round = (puzzle: Puzzle, right: number, n: number): number => {
  const key = puzzle.keys.readUInt32LE((n % 6) * 4);

  let x = (right ^ key) >>> 0;
  let y = 0;

  for (let i = 0; i < 4; i++) {
    y = ((y << 8) | puzzle.box[(x ^ y ^ Math.imul(n, 29)) & 255]!) >>> 0;
    x = ((x >>> 8) | (x << 24)) >>> 0;
  }

  x = Math.imul(y ^ rotl(right, 17), 0x85ebca6b) >>> 0;
  return (
    (rotl(x, (key & 15) + 5) + ((key ^ Math.imul(n, 0xc2b2ae35)) >>> 0)) >>> 0
  );
};

const halves = (challenge: bigint): readonly [number, number] => [
  Number(BigInt.asUintN(32, challenge)),
  Number(BigInt.asUintN(32, challenge >> 32n)),
];

const forward = (
  puzzle: Puzzle,
  left: number,
  right: number,
  n: number,
): readonly [number, number] => {
  const sum = (left + round(puzzle, right, n)) >>> 0;
  return [right, rotl(sum, ((right >>> 27) & 15) + 3)];
};

const backward = (
  puzzle: Puzzle,
  left: number,
  right: number,
  n: number,
): readonly [number, number] => {
  const sum = rotl(right, -(((left >>> 27) & 15) + 3));
  return [(sum - round(puzzle, left, n)) >>> 0, left];
};

export const createPuzzle = (challenge: bigint): Puzzle => {
  const box = Uint8Array.from({ length: BOX_SIZE }, (_, index) => index);
  for (let i = BOX_SIZE - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    const value = box[i]!;
    box[i] = box[j]!;
    box[j] = value;
  }

  return {
    challenge: BigInt.asUintN(64, challenge),
    keys: randomBytes(KEY_SIZE),
    box,
  };
};

export const derivePassword = (puzzle: Puzzle): Buffer => {
  let [left, right] = halves(puzzle.challenge);
  for (let n = ROUNDS - 1; n >= 0; n--) {
    [left, right] = backward(puzzle, left, right, n);
  }

  const password = Buffer.alloc(PROOF_SIZE);
  password.writeUInt32LE(left, 0);
  password.writeUInt32LE(right, 4);
  return password;
};

export const verifyProof = (puzzle: Puzzle, proof: Uint8Array): boolean => {
  if (proof.length !== PROOF_SIZE) {
    return false;
  }

  const password = Buffer.from(
    proof.buffer,
    proof.byteOffset,
    proof.byteLength,
  );

  let left = password.readUInt32LE(0);
  let right = password.readUInt32LE(4);

  for (let n = 0; n < ROUNDS; n++) {
    [left, right] = forward(puzzle, left, right, n);
  }

  const [wantLeft, wantRight] = halves(puzzle.challenge);
  return left === wantLeft && right === wantRight;
};

const PROOF_TEXT_LENGTH = PROOF_SIZE * 2;

export const decodeProof = (bytes: Uint8Array): Uint8Array | null => {
  if (bytes.length !== PROOF_TEXT_LENGTH) {
    return null;
  }

  const hex = Buffer.from(bytes).toString("latin1");
  if (!/^[0-9a-fA-F]+$/.test(hex)) {
    return null;
  }

  return Buffer.from(hex, "hex");
};

export const puzzleMask = (
  challenge: bigint,
  address: number,
  domain: number,
): number => {
  const [low, high] = halves(challenge);
  let x = (low ^ Math.imul(high, 0x9e3779b9)) >>> 0;
  x = (x + Math.imul(domain, 0x7f4a7c15)) >>> 0;
  x = (x + Math.imul(address, 0x85ebca6b)) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  x = Math.imul(x, 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 13)) >>> 0;
};

const tableFits = (data: Uint8Array, address: number, size: number): boolean =>
  Number.isSafeInteger(address) &&
  address >= 0 &&
  address + size <= data.length;

export const injectPuzzle = (
  puzzle: Puzzle,
  data: Uint8Array,
  keysAddress: number,
  boxAddress: number,
): void => {
  if (
    !tableFits(data, keysAddress, KEY_SIZE) ||
    !tableFits(data, boxAddress, BOX_SIZE)
  ) {
    throw new RangeError("Puzzle tables exceed game data");
  }

  const view = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  for (let i = 0; i < 6; i++) {
    const address = keysAddress + i * 4;
    view.writeUInt32LE(
      (puzzle.keys.readUInt32LE(i * 4) ^
        puzzleMask(puzzle.challenge, address, 0)) >>>
        0,
      address,
    );
  }

  for (let i = 0; i < BOX_SIZE; i++) {
    const address = boxAddress + i;
    data[address] =
      puzzle.box[i]! ^ (puzzleMask(puzzle.challenge, address, 1) & 255);
  }
};
