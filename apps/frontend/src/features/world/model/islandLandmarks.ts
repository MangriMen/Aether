import type { BuildingKind, Point3 } from './islandGrid';

import { BLOCK } from './islandGrid';
import { buildDoor } from './islandHouse';
import { addLamp, takePlot, type Site } from './islandSite';

/** Calls `visit` for a square of columns from `from` to `to`, both included. */
const forSquare = (
  from: number,
  to: number,
  visit: (a: number, b: number) => void,
): void => {
  for (let b = from; b <= to; b++) {
    for (let a = from; a <= to; a++) {
      visit(a, b);
    }
  }
};

const getMillWall = (a: number, b: number, k: number): number => {
  if (k < 2) {
    return BLOCK.cobble;
  }

  if (a % 3 === 0 && b % 3 === 0) {
    return BLOCK.log;
  }

  return k === 3 && (b === 1 || a === 2) ? BLOCK.lamp : BLOCK.plank;
};

/** Four arms of the sails, on the face towards the viewer. */
const buildSails = (site: Site, [x, y, z]: Point3): void => {
  const sail = (a: number, c: number, block: number) =>
    site.grid.put(x + 1 + a, y - 2, z + 6 + c, block);

  for (let k = 1; k < 6; k++) {
    for (const [a, c] of [
      [k, 0],
      [-k, 0],
      [0, k],
      [0, -k],
    ] as const) {
      sail(a, c, k < 2 ? BLOCK.log : BLOCK.snow);
    }

    if (k > 1) {
      for (const [a, c] of [
        [k, 1],
        [-k, -1],
        [-1, k],
        [1, -k],
      ] as const) {
        sail(a, c, BLOCK.snow);
      }
    }
  }

  sail(0, 0, BLOCK.log);
  site.grid.put(x + 1, y - 1, z + 6, BLOCK.log);
};

const buildWindmill = (site: Site, plot: Point3): Point3 => {
  const [x, y, z] = plot;

  for (let k = 0; k < 7; k++) {
    forSquare(0, 3, (a, b) => {
      if (a % 3 === 0 || b % 3 === 0) {
        site.grid.put(x + a, y + b, z + k, getMillWall(a, b, k));
      }
    });
  }

  for (let k = 0; k < 3; k++) {
    forSquare(k - 1, 4 - k, (a, b) =>
      site.grid.put(x + a, y + b, z + 7 + k, BLOCK.roof),
    );
  }

  buildSails(site, plot);
  buildDoor(site, x + 2, y, z);

  return [x + 2, y - 1, z];
};

const getLighthouseWall = (a: number, b: number, k: number): number => {
  if (k > 8) {
    return a !== 1 && b !== 1 ? BLOCK.log : BLOCK.lamp;
  }

  return Math.floor(k / 2) % 2 ? BLOCK.flag : BLOCK.snow;
};

const buildLighthouse = (site: Site, [x, y, z]: Point3): Point3 => {
  for (let k = 0; k < 10; k++) {
    forSquare(0, 2, (a, b) => {
      if (a !== 1 || b !== 1) {
        site.grid.put(x + a, y + b, z + k, getLighthouseWall(a, b, k));
      }
    });
  }

  forSquare(-1, 3, (a, b) => {
    if (a < 0 || b < 0 || a > 2 || b > 2) {
      site.grid.put(x + a, y + b, z + 8, BLOCK.cobble);
    }
  });
  forSquare(0, 2, (a, b) => site.grid.put(x + a, y + b, z + 10, BLOCK.roof));
  site.grid.put(x + 1, y + 1, z + 11, BLOCK.roof);
  buildDoor(site, x + 1, y, z);
  addLamp(site, [x + 1.5, y - 1.5, z + 9.5], 1.3);

  return [x + 1, y - 1, z];
};

const TOWER_HEIGHT = 8;

const isTowerWindow = (a: number, b: number, k: number): boolean =>
  (k === 3 || k === 5) &&
  ((b === 0 && a === (k === 3 ? 1 : 2)) ||
    (a === 0 && b === 2) ||
    (a === 3 && b === 1));

const buildBattlements = (site: Site, [x, y, z]: Point3): void => {
  forSquare(-1, 4, (a, b) => {
    if (a >= 0 && b >= 0 && a <= 3 && b <= 3) {
      return;
    }

    site.grid.put(x + a, y + b, z + TOWER_HEIGHT - 1, BLOCK.cobble);

    if ((a + b) & 1) {
      site.grid.put(x + a, y + b, z + TOWER_HEIGHT, BLOCK.cobble);
    }
  });
};

const buildFlag = (site: Site, [x, y, z]: Point3): void => {
  for (let k = 0; k < 5; k++) {
    site.grid.put(x + 1, y + 2, z + TOWER_HEIGHT + k, BLOCK.log);
  }

  for (const [a, k] of [
    [2, 4],
    [3, 4],
    [4, 4],
    [2, 3],
    [3, 3],
  ] as const) {
    site.grid.put(x + a, y + 2, z + TOWER_HEIGHT + k, BLOCK.flag);
  }
};

const buildTower = (site: Site, plot: Point3): Point3 => {
  const [x, y, z] = plot;

  for (let k = 0; k < TOWER_HEIGHT; k++) {
    forSquare(0, 3, (a, b) => {
      if (a % 3 === 0 || b % 3 === 0 || k === TOWER_HEIGHT - 1) {
        const block = isTowerWindow(a, b, k) ? BLOCK.lamp : BLOCK.cobble;
        site.grid.put(x + a, y + b, z + k, block);
      }
    });
  }

  buildBattlements(site, plot);
  buildFlag(site, plot);
  buildDoor(site, x + 1, y, z);

  return [x + 1, y - 1, z];
};

// Every world has its own landmark.
const LANDMARKS = [
  ['tower', buildTower],
  ['windmill', buildWindmill],
  ['lighthouse', buildLighthouse],
] as const satisfies readonly (readonly [
  BuildingKind,
  (site: Site, plot: Point3) => Point3,
])[];

/** Returns the step in front of the door, or nothing when there is no room. */
export const buildLandmark = (
  site: Site,
  seed: number,
  wanted: readonly [number, number],
): Point3 | null => {
  const plot = takePlot(site, 4, 4, wanted);

  if (!plot) {
    return null;
  }

  const [x, y, z] = plot;
  const [kind, build] = LANDMARKS[
    (seed >>> 9) % LANDMARKS.length
  ] as (typeof LANDMARKS)[number];
  addLamp(site, [x + 1.5, y - 1.5, z + 3.5], 1);
  const door = build(site, plot);
  site.buildings.push({ kind, position: door });

  return door;
};
