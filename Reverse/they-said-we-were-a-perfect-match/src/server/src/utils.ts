const NOISE_SIZE = 16;

export class Rng {
  private readonly s: Uint32Array;

  constructor(seed: Uint32Array) {
    this.s = Uint32Array.of(
      (seed[0]! ^ 0x1b873593) >>> 0,
      (seed[1]! ^ 0xcc9e2d51) >>> 0,
      (seed[2]! ^ 0x85ebca6b) >>> 0,
      (seed[3]! ^ 0xc2b2ae35) >>> 0,
    );

    if ((this.s[0]! | this.s[1]! | this.s[2]! | this.s[3]!) === 0) {
      this.s[0] = 1;
    }
  }

  next(): number {
    const t = (this.s[0]! ^ (this.s[0]! << 11)) >>> 0;
    this.s[0] = this.s[1]!;
    this.s[1] = this.s[2]!;
    this.s[2] = this.s[3]!;
    this.s[3] = (this.s[3]! ^ (this.s[3]! >>> 19) ^ t ^ (t >>> 8)) >>> 0;
    return this.s[3]!;
  }
}

export class Field {
  readonly v = new Uint8Array(NOISE_SIZE * NOISE_SIZE);

  constructor(rng: Rng) {
    for (let i = 0; i < NOISE_SIZE; i++) {
      for (let j = 0; j < NOISE_SIZE; j++) {
        this.v[i * NOISE_SIZE + j] = rng.next() >>> 24;
      }
    }
  }

  at(x: number, y: number): number {
    return this.v[x * NOISE_SIZE + y]!;
  }
}

export const lattice = (
  field: Field,
  step: number,
  rawX: number,
  rawY: number,
  width: number,
): number => {
  const x = Math.max(rawX, 0);
  const y = Math.max(rawY, 0);
  const period = step * (width / NOISE_SIZE);
  const n = NOISE_SIZE / step;
  const cx = Math.trunc(x / period) % n;
  const cy = Math.trunc(y / period) % n;
  const fx = Math.trunc(((x % period) * 255) / period);
  const fy = Math.trunc(((y % period) * 255) / period);
  const sx = Math.trunc((fx * fx * (3 * 256 - 2 * fx)) / 65536);
  const sy = Math.trunc((fy * fy * (3 * 256 - 2 * fy)) / 65536);
  const nx = (cx + 1) % n;
  const ny = (cy + 1) % n;
  const a = field.at(cx * step, cy * step);
  const b = field.at(nx * step, cy * step);
  const c = field.at(cx * step, ny * step);
  const d = field.at(nx * step, ny * step);
  const top = a + Math.trunc(((b - a) * sx) / 256);
  const bot = c + Math.trunc(((d - c) * sx) / 256);
  return (top + Math.trunc(((bot - top) * sy) / 256)) >>> 0;
};

export const offset = (
  field: Field,
  step: number,
  x: number,
  y: number,
  scale: number,
  width: number,
): number =>
  Math.trunc(((lattice(field, step, x, y, width) - 128) * scale) / 256);
