import type { Site } from './islandSite';
import type { Noise } from './noise';

import {
  BLOCK,
  getColumn,
  getVoxelIndex,
  ISLAND_COLUMNS,
  ISLAND_DEPTH,
  ISLAND_HEIGHT,
  ISLAND_WIDTH,
  isOnIsland,
  SIDES,
  type IslandGrid,
} from './islandGrid';
import { isDry } from './islandTerrain';
import { createDamageRandom, type Random } from './seed';

/** How a column of a broken island stands. */
export interface Columns {
  /** Blocks from this height up are not shown; 0 is a gap right through. */
  cut: Float32Array;
  /** How far the column has moved up; negative: it has sunk. */
  lift: Float32Array;
}

export const createColumns = (): Columns => ({
  cut: new Float32Array(ISLAND_COLUMNS).fill(ISLAND_HEIGHT),
  lift: new Float32Array(ISLAND_COLUMNS),
});

interface Pit {
  x: number;
  y: number;
  z: number;
  radius: number;
}

/** Pits next to the buildings, and three more on dry ground. */
const digPits = (site: Site, random: Random): Pit[] => {
  const pits = site.lamps
    .filter((_, i) => i % 2 === 0)
    .map(({ position: [x, y, z] }) => ({
      x: x + random() * 3 - 1.5,
      y: y + 3.5,
      z: z + 1.5 + random() * 2,
      radius: 2.6 + random() * 0.9,
    }));

  for (let dug = 0, tries = 0; dug < 3 && tries < 60; tries++) {
    const x = 3 + random() * (ISLAND_WIDTH - 6);
    const y = 2 + random() * (ISLAND_DEPTH * 0.6);
    const column = [Math.floor(x), Math.floor(y)] as const;

    if (isDry(site, ...column)) {
      const z = (site.heights[getColumn(...column)] as number) + 0.5;
      pits.push({ x, y, z, radius: 2.2 + random() * 1.4 });
      dug++;
    }
  }

  return pits;
};

/** The lowest block a pit takes out of the column: nothing above it stays. */
const getPitTop = (
  pits: readonly Pit[],
  [x, y]: readonly [number, number],
  random: Random,
): number => {
  let top: number = ISLAND_HEIGHT;

  for (const pit of pits) {
    const dx = x + 0.5 - pit.x;
    const dy = y + 0.5 - pit.y;
    const reach = pit.radius * pit.radius - dx * dx - dy * dy;

    if (reach > 0) {
      const floor = Math.floor(pit.z - Math.sqrt(reach) + random() * 0.7);
      top = Math.min(top, Math.max(2, floor));
    }
  }

  return top;
};

const isLeaves = (block: number): boolean =>
  block === BLOCK.leaves || block === BLOCK.meadowLeaves;

interface ColumnRuin {
  x: number;
  y: number;
  /** The ground height. */
  height: number;
  /** Everything from here up is gone. */
  top: number;
  isByCrack: boolean;
}

/** Pits empty the column, water drains, trees lose their leaves, lamps go out. */
const ruinColumn = (grid: IslandGrid, ruin: ColumnRuin): void => {
  const { x, y, height, top, isByCrack } = ruin;

  for (let z = 0; z < ISLAND_HEIGHT; z++) {
    const block = grid.get(x, y, z);

    if (!block || block === BLOCK.cloud) {
      continue;
    }

    if (z >= top || (block === BLOCK.water && isByCrack)) {
      grid.put(x, y, z, BLOCK.air);
    } else if (isLeaves(block)) {
      const isTrunk = grid.get(x, y, z - 1) === BLOCK.log && z < height + 4;
      grid.put(x, y, z, isTrunk ? BLOCK.log : BLOCK.air);
    } else if (block === BLOCK.lamp) {
      grid.put(x, y, z, BLOCK.dark);
    }
  }
};

const clearColumn = (grid: IslandGrid, x: number, y: number): void => {
  for (let z = 0; z < ISLAND_HEIGHT; z++) {
    if (grid.get(x, y, z) !== BLOCK.cloud) {
      grid.put(x, y, z, BLOCK.air);
    }
  }
};

const isRim = (site: Site, x: number, y: number): boolean =>
  SIDES.some(
    ([a, b]) =>
      !isOnIsland(x + a, y + b) || !site.heights[getColumn(x + a, y + b)],
  );

const damageColumn = (
  site: Site,
  noise: Noise,
  columns: Columns,
  [x, y]: readonly [number, number],
  top: number,
): void => {
  const column = getColumn(x, y);
  // How far from the main crack, and from the one across the far part.
  const across =
    x -
    ISLAND_WIDTH * 0.52 +
    (y - ISLAND_DEPTH / 2) * 0.42 +
    (noise(x * 0.35, y * 0.35) - 0.5) * 6;
  const along =
    y -
    ISLAND_DEPTH * 0.5 -
    (x - ISLAND_WIDTH * 0.52) * 0.22 +
    (noise(x * 0.4 + 4, y * 0.4) - 0.5) * 4;

  ruinColumn(site.grid, {
    x,
    y,
    height: site.heights[column] as number,
    top,
    isByCrack: Math.abs(across) < 9,
  });

  if (Math.abs(across) < 2.1) {
    columns.cut[column] = 0;
  } else if (across > 0) {
    columns.lift[column] = along > 0 ? -1.6 : -3.2;
  }

  // Pieces of the edge have fallen off.
  if (isRim(site, x, y) && noise(x * 0.8 + 9, y * 0.8 + 2) > 0.62) {
    columns.cut[column] = 0;
  }
};

const NEIGHBORS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const;

/** Removes what nothing holds: only blocks connected to the ground stay. */
const dropFloating = (grid: IslandGrid, { cut }: Columns): void => {
  const isHeld = (index: number) => Boolean(cut[index % ISLAND_COLUMNS]);
  const kept = new Set<number>();

  for (let column = 0; column < ISLAND_COLUMNS; column++) {
    if (isHeld(column) && grid.voxels[column]) {
      kept.add(column);
    }
  }

  // A set is walked in the order of adding, what is added on the way included.
  for (const index of kept) {
    const x = index % ISLAND_WIDTH;
    const y = Math.floor((index % ISLAND_COLUMNS) / ISLAND_WIDTH);
    const z = Math.floor(index / ISLAND_COLUMNS);

    for (const [a, b, c] of NEIGHBORS) {
      const next = getVoxelIndex(x + a, y + b, z + c);

      if (grid.get(x + a, y + b, z + c) && isHeld(next)) {
        kept.add(next);
      }
    }
  }

  grid.voxels.forEach((_, index) => {
    if (!kept.has(index)) {
      grid.voxels[index] = BLOCK.air;
    }
  });
};

const DEBRIS = [BLOCK.stone, BLOCK.cobble, BLOCK.plank, BLOCK.log] as const;

const scatterDebris = (
  site: Site,
  pits: readonly Pit[],
  random: Random,
): void => {
  for (let i = 0; i < 12; i++) {
    const pit = pits[i % pits.length];

    if (!pit) {
      return;
    }

    const x = Math.round(pit.x + (random() - 0.5) * 10);
    const y = Math.round(pit.y + (random() - 0.5) * 8);

    if (!isOnIsland(x, y) || !isDry(site, x, y)) {
      continue;
    }

    let z = ISLAND_HEIGHT - 6;

    while (z > 0 && !site.grid.get(x, y, z - 1)) {
      z--;
    }

    if (z > 2 && z <= (site.heights[getColumn(x, y)] as number)) {
      site.grid.put(x, y, z, DEBRIS[i % DEBRIS.length] as number);
    }
  }
};

/**
 * A crack right through, the far part sunk, pits where the buildings were, bare
 * trees, fallen edges. No lights and nothing built is left.
 */
export const damageIsland = (
  site: Site,
  seed: number,
  noise: Noise,
): Columns => {
  const random = createDamageRandom(seed);
  const pits = digPits(site, random);
  const columns = createColumns();

  for (let y = 0; y < ISLAND_DEPTH; y++) {
    for (let x = 0; x < ISLAND_WIDTH; x++) {
      if (site.heights[getColumn(x, y)]) {
        const top = getPitTop(pits, [x, y], random);
        damageColumn(site, noise, columns, [x, y], top);
      } else {
        clearColumn(site.grid, x, y);
      }
    }
  }

  dropFloating(site.grid, columns);
  scatterDebris(site, pits, random);
  site.lamps.length = 0;
  site.buildings.length = 0;

  return columns;
};
