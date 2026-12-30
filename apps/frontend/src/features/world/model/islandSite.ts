import type { Terrain } from './islandTerrain';

import {
  BLOCK,
  getColumn,
  ISLAND_COLUMNS,
  ISLAND_DEPTH,
  ISLAND_WIDTH,
  WATER_LEVEL,
  type Building,
  type Lamp,
  type Point3,
} from './islandGrid';
import { fillColumn, isDry } from './islandTerrain';

/** The terrain while things are being placed on it. */
export interface Site extends Terrain {
  /** Columns something already stands on. */
  used: Uint8Array;
  lamps: Lamp[];
  buildings: Building[];
}

export const createSite = (terrain: Terrain): Site => ({
  ...terrain,
  used: new Uint8Array(ISLAND_COLUMNS),
  lamps: [],
  buildings: [],
});

export const addLamp = (
  site: Site,
  position: Point3,
  strength: number,
): void => {
  site.lamps.push({ position, strength });
};

interface PlotSize {
  width: number;
  depth: number;
}

/** The lowest and highest ground of a free dry rectangle with a free rim. */
const surveyPlot = (
  site: Site,
  [x, y]: readonly [number, number],
  { width, depth }: PlotSize,
): { low: number; high: number } | null => {
  let low = 99;
  let high = 0;

  for (let b = -1; b <= depth; b++) {
    for (let a = -1; a <= width; a++) {
      const column = getColumn(x + a, y + b);
      const height = site.heights[column] as number;
      const isInside = a >= 0 && b >= 0 && a < width && b < depth;

      if (site.used[column] || !height || (isInside && height <= WATER_LEVEL)) {
        return null;
      }

      if (isInside) {
        low = Math.min(low, height);
        high = Math.max(high, height);
      }
    }
  }

  return { low, high };
};

const findBestPlot = (
  site: Site,
  size: PlotSize,
  [wantX, wantY]: readonly [number, number],
) => {
  let best: { x: number; y: number; low: number; high: number } | null = null;
  let bestScore = 1e9;

  for (let y = 2; y + size.depth < ISLAND_DEPTH - 1; y++) {
    for (let x = 2; x + size.width < ISLAND_WIDTH - 1; x++) {
      const survey = surveyPlot(site, [x, y], size);

      if (!survey || survey.high > 10) {
        continue;
      }

      const score =
        (survey.high - survey.low) * 2.6 +
        Math.abs(x + size.width / 2 - wantX) * 0.4 +
        Math.abs(y - wantY) * 0.6;

      if (score < bestScore) {
        bestScore = score;
        best = { x, y, ...survey };
      }
    }
  }

  return best;
};

/** Takes the plot and levels the ground under it; the rim is only cut down. */
const levelPlot = (
  site: Site,
  [x, y, level]: Point3,
  { width, depth }: PlotSize,
): void => {
  for (let b = -1; b <= depth; b++) {
    for (let a = -1; a <= width; a++) {
      const column = getColumn(x + a, y + b);
      const height = site.heights[column] as number;
      const isInside = a >= 0 && b >= 0 && a < width && b < depth;
      site.used[column] = 1;

      if ((isInside || height > level) && height > WATER_LEVEL) {
        site.heights[column] = level;
        fillColumn(site, x + a, y + b);
      }
    }
  }
};

/**
 * A level dry place for a building, as close to the wanted one as there is: its
 * near left corner and the height of its ground.
 */
export const takePlot = (
  site: Site,
  width: number,
  depth: number,
  wanted: readonly [number, number],
): Point3 | null => {
  const size = { width, depth };
  const best = findBestPlot(site, size, wanted);

  if (!best || best.high - best.low > 4) {
    return null;
  }

  const plot = [
    best.x,
    best.y,
    Math.round((best.low + best.high) / 2),
  ] as const;
  levelPlot(site, plot, size);

  return plot;
};

/** The foot of a lamp post, if the column is dry and free; nothing else takes it then. */
export const takeLampSpot = (
  site: Site,
  x: number,
  y: number,
): Point3 | null => {
  const column = getColumn(x, y);

  if (!isDry(site, x, y) || site.used[column]) {
    return null;
  }

  site.used[column] = 1;

  return [x, y, site.heights[column] as number];
};

/** A lamp on a pole. */
export const buildLampPost = (site: Site, [x, y, z]: Point3): void => {
  site.grid.put(x, y, z, BLOCK.log);
  site.grid.put(x, y, z + 1, BLOCK.log);
  site.grid.put(x, y, z + 2, BLOCK.lamp);
  addLamp(site, [x + 0.5, y + 0.5, z + 2.9], 0.9);
  site.buildings.push({ kind: 'lampPost', position: [x, y, z] });
};
