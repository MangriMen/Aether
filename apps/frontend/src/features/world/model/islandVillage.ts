import type { BuildLevel } from './world';

import {
  BLOCK,
  getColumn,
  ISLAND_DEPTH,
  ISLAND_WIDTH,
  type Point3,
} from './islandGrid';
import { buildHouse } from './islandHouse';
import { buildLandmark } from './islandLandmarks';
import { buildLampPost, takeLampSpot, takePlot, type Site } from './islandSite';
import { isDry } from './islandTerrain';
import { buildBoat, buildBridge, reserveBridge } from './islandWaterfront';

/** Across the island: where the village stands, away from the water. */
const getVillageX = (site: Site): number => {
  if (site.landscape !== 'river') {
    return ISLAND_WIDTH - site.waterX;
  }

  return ISLAND_WIDTH * (site.waterX > ISLAND_WIDTH / 2 ? 0.3 : 0.72);
};

/** A step from the village towards the far side of the island. */
const aside = (villageX: number, step: number): number =>
  villageX + (villageX > ISLAND_WIDTH / 2 ? step : -step);

const buildHomes = (
  site: Site,
  seed: number,
  level: BuildLevel,
): (Point3 | null)[] => {
  const villageX = getVillageX(site);
  const doors: (Point3 | null)[] = [];

  if (level > 2) {
    // At the top level the landmark moves across from the village.
    const wanted: readonly [number, number] =
      level > 3
        ? [ISLAND_WIDTH - villageX, ISLAND_DEPTH * 0.62]
        : [
            ISLAND_WIDTH * 0.5 + (villageX > ISLAND_WIDTH / 2 ? 7 : -7),
            ISLAND_DEPTH * 0.7,
          ];
    doors.push(buildLandmark(site, seed, wanted));
  }

  if (level > 0) {
    const size = {
      width: level > 1 ? 6 : 5,
      depth: 4,
      tall: level > 3 ? 4 : 3,
    };
    doors.push(buildHouse(site, size, [villageX, ISLAND_DEPTH * 0.34]));
  }

  if (level > 2) {
    const size = { width: 5, depth: 3, tall: 3 };
    doors.push(
      buildHouse(site, size, [aside(villageX, -9), ISLAND_DEPTH * 0.5]),
    );
  }

  if (level > 3) {
    const size = { width: 5, depth: 4, tall: 3 };
    doors.push(
      buildHouse(site, size, [ISLAND_WIDTH * 0.5, ISLAND_DEPTH * 0.42]),
    );
  }

  return doors;
};

/** Two beds of crops with a ditch between them. */
const buildField = (site: Site): void => {
  const plot = takePlot(site, 5, 3, [
    aside(getVillageX(site), 7),
    ISLAND_DEPTH * 0.25,
  ]);

  if (!plot) {
    return;
  }

  const [x, y, z] = plot;

  for (let a = 0; a < 5; a++) {
    for (let b = 0; b < 3; b++) {
      if (b === 1) {
        site.grid.put(x + a, y + b, z - 1, BLOCK.water);
      } else {
        site.grid.put(x + a, y + b, z, BLOCK.crop);
      }
    }
  }

  site.buildings.push({ kind: 'field', position: plot });
};

const paveStep = (site: Site, x: number, y: number): void => {
  const height = site.heights[getColumn(x, y)] as number;

  if (isDry(site, x, y) && height < 11 && !site.grid.get(x, y, height)) {
    site.grid.put(x, y, height - 1, BLOCK.path);
    site.used[getColumn(x, y)] = 1;
  }
};

/** A path from one door to the next, along the longer side first. */
const pavePath = (site: Site, from: Point3, to: Point3): void => {
  let [x, y] = from;
  const [endX, endY] = to;

  for (let step = 0; step < 60 && (x !== endX || y !== endY); step++) {
    if (Math.abs(endX - x) > Math.abs(endY - y)) {
      x += Math.sign(endX - x);
    } else {
      y += Math.sign(endY - y);
    }

    paveStep(site, x, y);
  }
};

const connectDoors = (site: Site, doors: readonly Point3[]): void => {
  doors.slice(1).forEach((door, i) => {
    pavePath(site, doors[i] as Point3, door);
  });
};

/**
 * Everything people built: more of it the higher the level. The small things take their
 * places first and the homes fit around them, so what stands at one level stays at the next.
 */
export const buildVillage = (
  site: Site,
  seed: number,
  level: BuildLevel,
): void => {
  if (level === 0) {
    return;
  }

  // Kept from the first level on: the boat must not move when the bridge comes.
  const crossing = reserveBridge(site);
  const lampSpot =
    crossing && takeLampSpot(site, crossing.from - 2, crossing.y);
  buildBoat(site);

  const isGrown = level > 1;

  if (isGrown) {
    buildField(site);
  }

  const doors = buildHomes(site, seed, level);

  if (isGrown && crossing) {
    doors.push(buildBridge(site, crossing));
  }

  connectDoors(
    site,
    doors.filter((door): door is Point3 => door !== null),
  );

  // Built after the homes: their lights come first among those that shine.
  if (isGrown && lampSpot) {
    buildLampPost(site, lampSpot);
  }
};
