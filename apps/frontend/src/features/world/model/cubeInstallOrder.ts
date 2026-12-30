import type { InstallStyle } from './world';

import { CUBE_BLOCKS, type CubeCell } from './cubeGrid';
import { grow, SIDES } from './growth';
import { createShapeRandom, type Random } from './seed';
import { randomDelay } from './stableMath';

export const CUBE_BLOCK_COUNT = CUBE_BLOCKS ** 3;

// A block of the cube as one number: z * 64 + y * 8 + x.
const LAYER = CUBE_BLOCKS * CUBE_BLOCKS;

const toCubeIndex = ([x, y, z]: CubeCell): number =>
  z * LAYER + y * CUBE_BLOCKS + x;

export const toCubeCell = (index: number): CubeCell => [
  index % CUBE_BLOCKS,
  Math.floor(index / CUBE_BLOCKS) % CUBE_BLOCKS,
  Math.floor(index / LAYER),
];

type Column = readonly [number, number];

const isOnFloor = (value: number): boolean => value >= 0 && value < CUBE_BLOCKS;

const distance = (dx: number, dy: number): number =>
  Math.sqrt(dx * dx + dy * dy);

/** The column with room that is closest to a full one, a bit at random. */
const findRoom = (
  heights: Uint8Array,
  [x, y]: Column,
  random: Random,
): Column => {
  let best: Column = [0, 0];
  let bestScore = Infinity;

  for (let i = 0; i < LAYER; i++) {
    if ((heights[i] ?? 0) >= CUBE_BLOCKS) {
      continue;
    }

    const column: Column = [i % CUBE_BLOCKS, Math.floor(i / CUBE_BLOCKS)];
    const score = distance(column[0] - x, column[1] - y) + random();

    if (score < bestScore) {
      best = column;
      bestScore = score;
    }
  }

  return best;
};

/** A block rolls off a heap to a neighbor two or more blocks lower. */
const rollDown = (heights: Uint8Array, from: Column): Column => {
  const heightAt = ([x, y]: Column) => heights[y * CUBE_BLOCKS + x] ?? 0;
  let at = from;

  for (;;) {
    let next: Column | undefined;
    let low = heightAt(at) - 2;

    for (const [dx, dy] of SIDES) {
      const column: Column = [at[0] + dx, at[1] + dy];

      if (
        isOnFloor(column[0]) &&
        isOnFloor(column[1]) &&
        heightAt(column) < low
      ) {
        low = heightAt(column);
        next = column;
      }
    }

    if (!next) {
      return at;
    }

    at = next;
  }
};

/** The blocks pour from a point that wanders over the floor, and heap up. */
const pour = (random: Random): number[] => {
  const heights = new Uint8Array(LAYER);
  const order: number[] = [];
  const target = (): Column => [random() * 7, random() * 7];
  let spout = target();
  let goal = target();

  while (order.length < CUBE_BLOCK_COUNT) {
    let far = distance(goal[0] - spout[0], goal[1] - spout[1]);

    if (far < 0.6) {
      goal = target();
      far = 9;
    }

    const step = (axis: 0 | 1) =>
      spout[axis] + ((goal[axis] - spout[axis]) / far) * 0.22;
    spout = [step(0), step(1)];

    const scatter = (value: number) =>
      Math.max(
        0,
        Math.min(7, Math.round(value + (random() + random() - 1) * 1.7)),
      );
    let column: Column = [scatter(spout[0]), scatter(spout[1])];

    if ((heights[column[1] * CUBE_BLOCKS + column[0]] ?? 0) >= CUBE_BLOCKS) {
      column = findRoom(heights, column, random);
    }

    const [x, y] = rollDown(heights, column);
    const i = y * CUBE_BLOCKS + x;
    const z = heights[i] ?? 0;
    heights[i] = z + 1;
    order.push(toCubeIndex([x, y, z]));
  }

  return order;
};

const getNeighbors = (index: number): number[] => {
  const cell = toCubeCell(index);

  return [1, CUBE_BLOCKS, LAYER].flatMap((stride, axis) => {
    const value = cell[axis] as number;

    return [
      ...(value < CUBE_BLOCKS - 1 ? [index + stride] : []),
      ...(value > 0 ? [index - stride] : []),
    ];
  });
};

/**
 * The cube grows from three points on the floor. Every block lets the growth
 * through at its own speed, so the edge of the growth is ragged.
 */
const sprout = (random: Random): number[] => {
  const slow = Array.from(
    { length: CUBE_BLOCK_COUNT },
    () => 0.08 + randomDelay(random(), 1.7),
  );
  const starts = [0, 0.9, 1.8].map((when) => {
    const row = Math.floor(2 + random() * 6);

    return [row * CUBE_BLOCKS + Math.floor(2 + random() * 6), when] as const;
  });

  return grow({ slow, starts, getNeighbors }).order;
};

// The frames of an install ask for the same order over and over.
const KEPT_ORDERS = 64;
const orders = new Map<string, readonly number[]>();

/** All the blocks of the cube in the order an install puts them, by their index. */
export const getCubeInstallOrder = (
  seed: number,
  style: InstallStyle,
): readonly number[] => {
  const key = `${seed}|${style}`;
  let order = orders.get(key);

  if (!order) {
    order = (style === 'set' ? sprout : pour)(createShapeRandom(seed));

    if (orders.size >= KEPT_ORDERS) {
      orders.clear();
    }

    orders.set(key, order);
  }

  return order;
};
