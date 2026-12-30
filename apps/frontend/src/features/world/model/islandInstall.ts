import type { InstallStyle } from './world';

import { createIsland } from './island';
import {
  BASE_FLAG,
  FLYING_FLAG,
  ISLAND_COLUMNS,
  RAW_BLOCK,
} from './islandGrid';
import { getIslandInstallOrder } from './islandInstallOrder';
import { toScene, type IslandScene } from './islandScene';

// A block falls from this many blocks above its place, this fast already.
const DROP_BLOCKS = 8;
const FIRST_SPEED = 6;
const GRAVITY = 150;
// How much faster a column falls for every further block that waits.
const HURRY = 0.45;

/** An island being built: which blocks stand and which are on their way. */
export const createIslandInstall = (input: {
  seed: number;
  secondsPlayed: number;
  style: InstallStyle;
}) => {
  const island = createIsland({
    seed: input.seed,
    secondsPlayed: input.secondsPlayed,
    state: 'ready',
  });
  const order = getIslandInstallOrder(island, input.style);
  const rank = (cell: number) => order.blocks[cell] as number;

  // The blocks of every column in the order they come.
  const columns: number[][] = Array.from({ length: ISLAND_COLUMNS }, () => []);
  island.voxels.forEach((block, cell) => {
    if (block) {
      columns[cell % ISLAND_COLUMNS]!.push(cell);
    }
  });
  columns.forEach((cells) => cells.sort((a, b) => rank(a) - rank(b)));

  const standing = new Int16Array(ISLAND_COLUMNS);
  // Of the block that falls in a column: how high above its place, 0 for none, and its speed.
  const heights = new Float32Array(ISLAND_COLUMNS);
  const speeds = new Float32Array(ISLAND_COLUMNS);
  let lampCount = 0;

  const countLamps = (shown: number) =>
    order.lamps.filter((when) => when < shown).length;

  /** How many blocks of the column are due, from this one of its order on. */
  const countDue = (cells: number[], from: number, shown: number): number => {
    let end = from;

    while (end < cells.length && rank(cells[end]!) <= shown) {
      end++;
    }

    return end - from;
  };

  const fall = (column: number, late: number, seconds: number): void => {
    const step = seconds * (1 + late * HURRY);
    speeds[column] = (speeds[column] as number) + GRAVITY * step;
    heights[column] = (heights[column] as number) - speeds[column]! * step;

    if (heights[column]! <= 0.02) {
      heights[column] = 0;
      standing[column] = standing[column]! + 1;
    }
  };

  const stepColumn = (
    column: number,
    shown: number,
    seconds: number,
  ): boolean => {
    const cells = columns[column]!;
    const was = standing[column]!;

    while (standing[column]! && rank(cells[standing[column]! - 1]!) > shown) {
      standing[column] = standing[column]! - 1;
      heights[column] = 0;
    }

    // Grey ground is only painted, and nothing falls where blocks appear in place.
    while (
      countDue(cells, standing[column]!, shown) &&
      (input.style === 'set' ||
        island.voxels[cells[standing[column]!]!]! & BASE_FLAG)
    ) {
      standing[column] = standing[column]! + 1;
    }

    const due = countDue(cells, standing[column]!, shown);

    if (!due) {
      const isDropped = heights[column] !== 0;
      heights[column] = 0;

      return isDropped || standing[column] !== was;
    }

    if (!heights[column]) {
      heights[column] = DROP_BLOCKS;
      speeds[column] = FIRST_SPEED;
    }

    fall(column, due - 1, seconds);

    return true;
  };

  return {
    /** Everything due stands, with nothing in the air. */
    place: (shown: number): void => {
      columns.forEach((cells, column) => {
        standing[column] = countDue(cells, 0, shown);
        heights[column] = 0;
      });
      lampCount = countLamps(shown);
    },
    /** Moves the blocks on; true when the island looks different. */
    step: (shown: number, seconds: number): boolean => {
      let isChanged = false;

      for (let column = 0; column < ISLAND_COLUMNS; column++) {
        isChanged = stepColumn(column, shown, seconds) || isChanged;
      }

      const lit = countLamps(shown);
      isChanged ||= lit !== lampCount;
      lampCount = lit;

      return isChanged;
    },
    isFalling: (): boolean => heights.some(Boolean),
    /** How many blocks stand. */
    countStanding: (): number =>
      standing.reduce((total, count) => total + count, 0),
    scene: (
      isNight: boolean,
      shown: number,
      isPlaying?: boolean,
    ): IslandScene => {
      const voxels = island.voxels.map((block) =>
        block & BASE_FLAG ? RAW_BLOCK : 0,
      );

      columns.forEach((cells, column) => {
        for (let i = 0; i < standing[column]!; i++) {
          const cell = cells[i]!;
          voxels[cell] = island.voxels[cell]! & ~BASE_FLAG;
        }

        if (heights[column]) {
          const cell = cells[standing[column]!]!;
          voxels[cell] = (island.voxels[cell]! & ~BASE_FLAG) | FLYING_FLAG;
        }
      });

      const lamps = island.lamps.filter(
        (_, index) => (order.lamps[index] as number) < shown,
      );
      const scene = toScene(
        island,
        { voxels, lamps },
        { state: 'installing', isNight, isPlaying },
      );

      heights.forEach((height, column) => {
        scene.columns[column * 4 + 3] = height;
      });

      return scene;
    },
  };
};

export type IslandInstall = ReturnType<typeof createIslandInstall>;
