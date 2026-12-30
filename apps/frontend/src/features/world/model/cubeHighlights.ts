import type { BuildLevel } from './world';

import { CUBE_BLOCKS, CUBE_VOLUME } from './cubeGrid';
import { randomIndex, type Random } from './seed';

type Point = readonly [number, number];

const SHAPES: readonly (readonly Point[])[] = [
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [2, 1],
  ],
  [
    [0, 0],
    [0, 1],
    [1, 1],
    [1, 2],
  ],
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [1, 1],
  ],
  [
    [0, 0],
    [1, 0],
    [1, 1],
    [2, 1],
  ],
  [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ],
  [
    [0, 0],
    [0, 1],
    [0, 2],
    [1, 2],
  ],
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [0, 1],
    [1, 1],
  ],
];
const SHAPES_PER_FACE = [0, 1, 1, 1, 2] as const;

// A face is an even/odd pair per axis: x, then y, then z, near side first.
const FACES = 6;

// On a small picture many blocks merge into noise.
const countShapes = (
  face: number,
  level: BuildLevel,
  isSmall: boolean,
): number => {
  if (isSmall) {
    return face % 2 === 0 && face < 4 ? 0 : Number(level > 0);
  }

  return SHAPES_PER_FACE[level] + Number(face === 5 && level > 2);
};

const isTouching = (point: Point, taken: readonly Point[]): boolean =>
  taken.some(
    (other) =>
      Math.abs(other[0] - point[0]) < 2 && Math.abs(other[1] - point[1]) < 2,
  );

/** A shape at a random place of a face, turned over half of the times. */
const drawShape = (random: Random): Point[] => {
  const shape = SHAPES[randomIndex(random, SHAPES.length)] as readonly Point[];
  const isFlipped = random() > 0.5;
  const left = randomIndex(random, CUBE_BLOCKS);
  const top = randomIndex(random, CUBE_BLOCKS);

  return shape.map(([a, b]) =>
    isFlipped ? [left + b, top + a] : [left + a, top + b],
  );
};

/** Shapes that do not touch each other, on one face. */
const placeShapes = (random: Random, count: number): Point[] => {
  const taken: Point[] = [];

  for (let placed = 0, tries = 0; placed < count && tries < 40; tries++) {
    const points = drawShape(random);
    const fits = points.every(
      (point) =>
        point[0] <= CUBE_BLOCKS &&
        point[1] <= CUBE_BLOCKS &&
        !isTouching(point, taken),
    );

    if (fits) {
      taken.push(...points);
      placed++;
    }
  }

  return taken;
};

const toVolume = (face: number, [a, b]: Point) => {
  const side = face % 2 ? CUBE_VOLUME - 1 : 0;
  const cells = [
    [side, a + 1, b + 1],
    [a + 1, side, b + 1],
    [a + 1, b + 1, side],
  ] as const;

  return cells[Math.floor(face / 2)] as (typeof cells)[number];
};

/** The cells of the light blocks, in the volume. */
export const getCubeHighlights = (
  random: Random,
  level: BuildLevel,
  isSmall: boolean,
): (readonly [number, number, number])[] =>
  Array.from({ length: FACES }, (_, face) =>
    placeShapes(random, countShapes(face, level, isSmall)).map((point) =>
      toVolume(face, point),
    ),
  ).flat();
