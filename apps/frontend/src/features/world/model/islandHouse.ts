import { BLOCK, type Point3 } from './islandGrid';
import { addLamp, takePlot, type Site } from './islandSite';

interface HouseSize {
  width: number;
  depth: number;
  /** The height of the walls. */
  tall: number;
}

/** What is built instead, where the wanted house finds no room: homes never get fewer. */
const SMALL_HOUSES = [
  { width: 4, depth: 3 },
  { width: 3, depth: 3 },
] as const;

const getWallBlock = (
  [a, b, k]: Point3,
  { width, depth }: HouseSize,
): number => {
  const isEndX = a === 0 || a === width - 1;
  const isEndY = b === 0 || b === depth - 1;

  if (isEndX && isEndY) {
    return BLOCK.log;
  }

  const isWindow = k % 3 === 1 && (isEndY ? a % 2 === 1 : b === depth >> 1);

  return isWindow ? BLOCK.lamp : BLOCK.plank;
};

const buildWalls = (site: Site, [x, y, z]: Point3, size: HouseSize): void => {
  for (let k = 0; k < size.tall; k++) {
    for (let b = 0; b < size.depth; b++) {
      for (let a = 0; a < size.width; a++) {
        const isWall =
          a === 0 || a === size.width - 1 || b === 0 || b === size.depth - 1;

        if (isWall) {
          site.grid.put(x + a, y + b, z + k, getWallBlock([a, b, k], size));
        }
      }
    }
  }
};

/** A row of planks under the slopes, up to but not including `end`. */
const fillGable = (site: Site, [x, y, z]: Point3, end: number): void => {
  for (let row = y; row < end; row++) {
    site.grid.put(x, row, z, BLOCK.plank);
  }
};

/** Two slopes that meet over the middle, with gables of planks under them. */
const buildRoof = (
  site: Site,
  [x, y, z]: Point3,
  { width, depth, tall }: HouseSize,
): void => {
  for (let step = 0; y - 1 + step <= y + depth - step; step++) {
    const slopes = [y - 1 + step, y + depth - step] as const;

    for (let a = -1; a <= width; a++) {
      for (const b of slopes) {
        site.grid.put(x + a, b, z + tall + step, BLOCK.roof);
      }

      if (a >= 0 && a < width) {
        fillGable(site, [x + a, slopes[0] + 1, z + tall + step], slopes[1]);
      }
    }
  }
};

export const buildDoor = (site: Site, x: number, y: number, z: number) => {
  site.grid.put(x, y, z, BLOCK.dark);
  site.grid.put(x, y, z + 1, BLOCK.dark);
};

/** Returns the step in front of the door, or nothing when there is no room. */
export const buildHouse = (
  site: Site,
  { width, depth, tall }: HouseSize,
  wanted: readonly [number, number],
): Point3 | null => {
  let plot: Point3 | null = null;

  for (const smaller of [{ width, depth }, ...SMALL_HOUSES]) {
    plot = takePlot(site, smaller.width, smaller.depth, wanted);

    if (plot) {
      ({ width, depth } = smaller);
      break;
    }
  }

  if (!plot) {
    return null;
  }

  const [x, y, z] = plot;
  const size = { width, depth, tall };
  const door = x + (width >> 1);
  buildWalls(site, plot, size);
  buildDoor(site, door, y, z);
  buildRoof(site, plot, size);

  for (let k = 0; k < 5; k++) {
    site.grid.put(x + width - 2, y + depth - 1, z + tall + k, BLOCK.cobble);
  }

  addLamp(site, [door + 0.5, y - 1.2, z + 1.6], 1.15);
  addLamp(site, [x - 1, y + depth / 2, z + 1.6], 0.7);
  site.buildings.push({ kind: 'house', position: [door, y - 1, z] });

  return [door, y - 1, z];
};
