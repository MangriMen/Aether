import {
  getColumn,
  getColumnPlace,
  ISLAND_COLUMNS,
  ISLAND_DEPTH,
  ISLAND_HEIGHT,
} from './islandGrid';
import {
  BLOCK_KINDS,
  MAX_LAMPS,
  SCENE_LOOKS,
  toLampData,
  type IslandScene,
} from './islandScene';

// In every column the old island sinks and the new one rises; the columns start in a wave.
const DOWN_MS = 80;
const UP_MS = 280;
const SPREAD_MS = 140;

export const SWAP_MS = DOWN_MS + UP_MS + SPREAD_MS;

/** When each column starts: the wave comes from the middle of the left side. */
const WAITS = (() => {
  const distances = Array.from({ length: ISLAND_COLUMNS }, (_, column) => {
    const [x, y] = getColumnPlace(column);

    return Math.hypot(x + 0.5, y + 0.5 - ISLAND_DEPTH / 2);
  });
  const near = Math.min(...distances);
  const span = Math.max(...distances) - near;

  return distances.map((distance) => ((distance - near) / span) * SPREAD_MS);
})();

const clampShare = (value: number): number => Math.min(1, Math.max(0, value));

/**
 * A look no column of the scene shows, for the island that comes next; `undefined` when a
 * row of swaps cut short has taken them all.
 */
export const findFreeLook = ({ columns }: IslandScene): number | undefined => {
  const taken = new Set<number>();

  for (let column = 0; column < ISLAND_COLUMNS; column++) {
    if ((columns[column * 4 + 1] as number) > 0) {
      taken.add(columns[column * 4 + 2] as number);
    }
  }

  return Array.from({ length: SCENE_LOOKS }, (_, look) => look).find(
    (look) => !taken.has(look),
  );
};

/** How one column stands: which island it is of, its height and how far it has come. */
const getStand = (column: number, elapsed: number) => {
  const time = elapsed - (WAITS[column] as number);

  if (time < DOWN_MS) {
    const sunk = clampShare(time / DOWN_MS);

    return { isNew: false, height: 1 - sunk ** 2, presence: 1 - sunk };
  }

  const risen = clampShare((time - DOWN_MS) / UP_MS);

  return { isNew: true, height: 1 - (1 - risen) ** 3, presence: risen };
};

const getColumnOfLamp = (lamp: readonly number[]): number =>
  getColumn(Math.floor(lamp[0] as number), Math.floor(lamp[1] as number));

/** The lights of a scene, each as x, y, z and strength. */
const readLamps = ({ lamps, lampCount }: IslandScene): number[][] =>
  Array.from({ length: lampCount }, (_, index) => [
    ...lamps.subarray(index * 4, index * 4 + 4),
  ]);

/** The lights of the columns that show their island, as bright as far as it stands there. */
const pickLamps = (from: IslandScene, to: IslandScene, elapsed: number) => {
  const pick = (scene: IslandScene, isNew: boolean) =>
    readLamps(scene).flatMap((lamp) => {
      const stand = getStand(getColumnOfLamp(lamp), elapsed);

      return stand.isNew === isNew && stand.presence > 0
        ? [[...lamp.slice(0, 3), (lamp[3] as number) * stand.presence]]
        : [];
    });

  return [...pick(to, true), ...pick(from, false)].slice(0, MAX_LAMPS);
};

/** The looks of `from` with the first look of `to` at `look`. */
const addLook = (from: IslandScene, to: IslandScene, look: number) => {
  const colors = from.colors.slice();
  colors.set(to.colors.subarray(0, BLOCK_KINDS * 3), look * BLOCK_KINDS * 3);
  const dead = from.dead.slice();
  dead[look] = to.dead[0] as number;
  const glow = from.glow.slice();
  glow[look] = to.glow[0] as number;

  return { colors, dead, glow };
};

/**
 * The frame of a swap: every column is taken whole from the island that goes or from the one
 * that comes, which gets the look `look`. `from` may itself be a frame of a swap.
 */
export const mixIslands = (
  from: IslandScene,
  to: IslandScene,
  look: number,
  elapsed: number,
): IslandScene => {
  const voxels = new Uint8Array(from.voxels.length);
  const columns = new Float32Array(from.columns.length);

  for (let column = 0; column < ISLAND_COLUMNS; column++) {
    const stand = getStand(column, elapsed);
    const source = stand.isNew ? to : from;

    for (let z = 0; z < ISLAND_HEIGHT; z++) {
      const index = z * ISLAND_COLUMNS + column;
      voxels[index] = source.voxels[index] as number;
    }

    const texel = column * 4;
    const cut = source.columns[texel + 1] as number;

    columns[texel] = source.columns[texel] as number;
    // The island that goes is cut down from where it stands, the other rises from nothing.
    columns[texel + 1] = stand.isNew
      ? Math.min(cut, ISLAND_HEIGHT * stand.height)
      : cut * stand.height;
    columns[texel + 2] = stand.isNew
      ? look
      : (source.columns[texel + 2] as number);
    // Where a block of an install in this column has got to.
    columns[texel + 3] = source.columns[texel + 3] as number;
  }

  return {
    voxels,
    columns,
    ...addLook(from, to, look),
    ...toLampData(pickLamps(from, to, elapsed)),
  };
};
