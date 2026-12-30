import type { InstallStyle } from './world';

import { CUBE_BLOCK_COUNT } from './cubeInstallOrder';

/** A block takes this long to fall, from this many blocks above its place. */
const FALL_SECONDS = 0.2;
export const DROP_BLOCKS = 4.5;
/** As many blocks as the drawing takes in the air. */
export const CUBE_AIR = 16;
// Blocks a second: at least this many, more the further behind.
const LEAST_RATE = 40;
const RATE_PER_BLOCK = 6;
const MOST_WAITING = 48;

/** The blocks of a cube on their way, counted in the order of the install. */
export interface CubeFlight {
  landed: number;
  /** Seconds in the air of the blocks that follow the landed ones. */
  air: number[];
  /** A part of a block that is due to take off. */
  due: number;
}

export const getCubeBlockCount = (share: number): number =>
  Math.round(share * CUBE_BLOCK_COUNT);

export const createCubeFlight = (share: number): CubeFlight => ({
  landed: getCubeBlockCount(share),
  air: [],
  due: 0,
});

const land = (flight: CubeFlight, seconds: number): CubeFlight => {
  const air = flight.air.map((age) => age + seconds);
  let landed = flight.landed;

  while (air.length && (air[0] as number) >= FALL_SECONDS) {
    air.shift();
    landed++;
  }

  return { ...flight, landed, air };
};

/** The flight this many seconds later, towards this many blocks. */
export const stepCubeFlight = (
  flight: CubeFlight,
  count: number,
  style: InstallStyle,
  seconds: number,
): CubeFlight => {
  // Taken apart from the last block placed.
  if (count < flight.landed) {
    return { landed: count, air: [], due: 0 };
  }

  const next = land(flight, seconds);
  let gap = count - next.landed - next.air.length;

  // More than the air can take: the earliest just stand, so the cube keeps up.
  if (gap > MOST_WAITING) {
    next.landed += gap - MOST_WAITING;
    gap = MOST_WAITING;
  }

  if (gap <= 0) {
    return { ...next, due: 0 };
  }

  const rate = Math.max(LEAST_RATE, gap * RATE_PER_BLOCK);
  let due = next.due + rate * seconds;

  while (
    due >= 1 &&
    gap > 0 &&
    (style === 'set' || next.air.length < CUBE_AIR)
  ) {
    if (style === 'set') {
      next.landed++;
    } else {
      next.air.push(Math.min((due - 1) / rate, FALL_SECONDS * 0.9));
    }

    due--;
    gap--;
  }

  return { ...next, due: Math.min(due, 1) };
};

/** How high above its place each block in the air is, in blocks. */
export const getCubeHeights = ({ air }: CubeFlight): number[] =>
  air.map((age) => DROP_BLOCKS * (1 - (age / FALL_SECONDS) ** 2));
