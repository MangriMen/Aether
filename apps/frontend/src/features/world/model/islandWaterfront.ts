import type { Site } from './islandSite';

import {
  BLOCK,
  getColumn,
  ISLAND_DEPTH,
  ISLAND_WIDTH,
  WATER_LEVEL,
  type Point3,
} from './islandGrid';
import { isDry, isWet } from './islandTerrain';

const heightAt = (site: Site, x: number, y: number): number =>
  site.heights[getColumn(x, y)] as number;

/** Two dry banks of about the same height, `width` blocks of water between. */
const areBanks = (site: Site, x: number, y: number, width: number): boolean => {
  const left = x - width - 1;

  return (
    width > 2 &&
    width < 9 &&
    isDry(site, x, y) &&
    isDry(site, x, y + 1) &&
    isDry(site, left, y) &&
    isDry(site, left, y + 1) &&
    Math.abs(heightAt(site, x, y) - heightAt(site, left, y)) < 2
  );
};

interface Crossing {
  from: number;
  to: number;
  y: number;
}

const findCrossing = (site: Site): Crossing | null => {
  for (let y = 3; y < ISLAND_DEPTH - 5; y++) {
    let width = 0;

    for (let x = 3; x < ISLAND_WIDTH - 2; x++) {
      if (isWet(site, x, y) && isWet(site, x, y + 1)) {
        width++;
      } else if (areBanks(site, x, y, width)) {
        return { from: x - width - 1, to: x, y };
      } else {
        width = 0;
      }
    }
  }

  return null;
};

/**
 * Takes the place of a bridge, built or not yet: nothing else stands there. Nothing when
 * there is no river.
 */
export const reserveBridge = (site: Site): Crossing | null => {
  const crossing = findCrossing(site);

  if (!crossing) {
    return null;
  }

  const { from, to, y } = crossing;

  for (let x = from; x <= to; x++) {
    site.used[getColumn(x, y)] = 1;
    site.used[getColumn(x, y + 1)] = 1;
  }

  // The post at the end of the rail.
  site.used[getColumn(from, y - 1)] = 1;

  return crossing;
};

/** Returns where a path reaches the bridge. */
export const buildBridge = (site: Site, { from, to, y }: Crossing): Point3 => {
  for (let x = from; x <= to; x++) {
    for (const row of [y, y + 1]) {
      const height = heightAt(site, x, row);
      const deck = height - Number(height > WATER_LEVEL);
      site.grid.put(x, row, Math.max(WATER_LEVEL, deck), BLOCK.plank);
    }
  }

  site.grid.put(from, y - 1, heightAt(site, from, y), BLOCK.log);
  site.buildings.push({ kind: 'bridge', position: [from, y, WATER_LEVEL] });

  return [from, y, 0];
};

const isFreeWater = (site: Site, x: number, y: number): boolean => {
  for (let a = -1; a < 5; a++) {
    for (let c = -1; c < 3; c++) {
      if (!isWet(site, x + a, y + c) || site.used[getColumn(x + a, y + c)]) {
        return false;
      }
    }
  }

  return true;
};

const findMooring = (site: Site): readonly [number, number] | null => {
  for (let y = 2; y < ISLAND_DEPTH - 4; y++) {
    for (let x = 3; x < ISLAND_WIDTH - 6; x++) {
      if (isFreeWater(site, x, y)) {
        return [x, y];
      }
    }
  }

  return null;
};

const buildHullAndSail = (site: Site, x: number, y: number): void => {
  const z = WATER_LEVEL;

  for (let a = 0; a < 4; a++) {
    site.grid.put(x + a, y, z, BLOCK.log);
    site.grid.put(x + a, y + 1, z, BLOCK.log);
  }

  for (let k = 1; k < 5; k++) {
    site.grid.put(x + 1, y, z + k, BLOCK.log);
  }

  for (let k = 2; k < 5; k++) {
    for (let a = 2; a < 7 - k; a++) {
      site.grid.put(x + a, y, z + k, BLOCK.snow);
    }
  }
};

export const buildBoat = (site: Site): void => {
  const mooring = findMooring(site);

  if (!mooring) {
    return;
  }

  const [x, y] = mooring;
  buildHullAndSail(site, x, y);

  for (let a = -1; a < 5; a++) {
    for (let c = 0; c < 2; c++) {
      site.used[getColumn(x + a, y + c)] = 1;
    }
  }

  site.buildings.push({ kind: 'boat', position: [x, y, WATER_LEVEL] });
};
