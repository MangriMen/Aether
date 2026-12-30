import { createRandom, type Random } from './seed';

const lerp = (from: number, to: number, share: number): number =>
  from + (to - from) * share;

/** Whether a point of the world is of the second color: large soft patches in 3D. */
export type Patch = (x: number, y: number, z?: number) => boolean;

export const createPatch = (seed: number): Patch => {
  const random = createRandom(seed);
  const values = Array.from({ length: 512 }, () => random());
  const valueAt = (x: number, y: number, z: number) =>
    values[(x * 7 + y * 57 + z * 131) & 511] as number;

  return (x, y, z = 0) => {
    const cellX = Math.floor(x);
    const cellY = Math.floor(y);
    const cellZ = Math.floor(z);
    const u = x - cellX;
    const v = y - cellY;
    const layer = (k: number) =>
      lerp(
        lerp(valueAt(cellX, cellY, k), valueAt(cellX + 1, cellY, k), u),
        lerp(valueAt(cellX, cellY + 1, k), valueAt(cellX + 1, cellY + 1, k), u),
        v,
      );

    return lerp(layer(cellZ), layer(cellZ + 1), z - cellZ) > 0.5;
  };
};

/** Smooth noise in [0, 1) over the plane. */
export type Noise = (x: number, y: number) => number;

/** Takes 256 numbers from the stream. */
export const createValueNoise = (random: Random): Noise => {
  const values = Array.from({ length: 256 }, () => random());
  const valueAt = (x: number, y: number) =>
    values[((x & 15) * 16 + (y & 15)) & 255] as number;
  const smooth = (share: number) => share * share * (3 - 2 * share);

  return (x, y) => {
    const cellX = Math.floor(x);
    const cellY = Math.floor(y);
    const u = smooth(x - cellX);

    return lerp(
      lerp(valueAt(cellX, cellY), valueAt(cellX + 1, cellY), u),
      lerp(valueAt(cellX, cellY + 1), valueAt(cellX + 1, cellY + 1), u),
      smooth(y - cellY),
    );
  };
};
