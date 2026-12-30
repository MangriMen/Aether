import type { InstallStyle, WorldState } from './world';

import { createIsland, type Island } from './island';
import { BASE_FLAG, BLOCK, ISLAND_COLUMNS, RAW_BLOCK } from './islandGrid';
import { getIslandInstallOrder } from './islandInstallOrder';

/** As many lamps as the drawing takes. */
export const MAX_LAMPS = 8;

export const BLOCK_KINDS = Object.keys(BLOCK).length;

/**
 * How many islands a scene can hold at once: a swap cut short by another keeps what it
 * showed.
 */
export const SCENE_LOOKS = 4;

/** Everything a picture of an island depends on, apart from its size. */
export interface IslandSceneInput {
  seed: number;
  secondsPlayed: number;
  state: WorldState;
  /** From 0 to 1, while installing. */
  progress: number;
  isNight: boolean;
  /** The game runs: the lights are on by day too. */
  isPlaying?: boolean | undefined;
  /** The order the blocks of an install come in; they fall unless told otherwise. */
  style?: InstallStyle;
}

/**
 * What is drawn, as the drawing takes it. An island standing still has one look, the first;
 * in a swap every column says which look it has.
 */
export interface IslandScene {
  /** A kind of block per cell, RAW_BLOCK for grey ground; 0 is air. */
  voxels: Uint8Array;
  /** Per column: lift, cut, look and one unused, a texel each. */
  columns: Float32Array;
  /** Per look: three channels from 0 to 1 for every kind of block. */
  colors: Float32Array;
  /** Per look: how much of its color a damaged island has lost. */
  dead: Float32Array;
  /** Per look: 1 where the windows shine. */
  glow: Float32Array;
  /** x, y, z and strength of every light. */
  lamps: Float32Array;
  lampCount: number;
}

const BROKEN_DEAD = 0.6;

/** The lights as the drawing takes them: the first ones, as many as it has room for. */
export const toLampData = (lamps: readonly (readonly number[])[]) => {
  const shining = lamps.slice(0, MAX_LAMPS);
  const data = new Float32Array(MAX_LAMPS * 4);
  shining.forEach((lamp, index) => {
    data.set(lamp, index * 4);
  });

  return { lamps: data, lampCount: shining.length };
};

/** The blocks that stand, and the lights that are on. */
const standAt = (island: Island, input: IslandSceneInput) => {
  if (input.state !== 'installing') {
    return {
      voxels: island.voxels.map((block) => block & ~BASE_FLAG),
      lamps: island.lamps,
    };
  }

  const order = getIslandInstallOrder(island, input.style ?? 'fall');
  const voxels = island.voxels.map((block, index) => {
    if (block && (order.blocks[index] as number) <= input.progress) {
      return block & ~BASE_FLAG;
    }

    return block & BASE_FLAG ? RAW_BLOCK : 0;
  });
  const lamps = island.lamps.filter(
    (_, index) => (order.lamps[index] as number) < input.progress,
  );

  return { voxels, lamps };
};

export const composeIsland = (input: IslandSceneInput): IslandScene => {
  // An install is shown as a part of the finished island.
  const island = createIsland({
    seed: input.seed,
    secondsPlayed: input.secondsPlayed,
    state: input.state === 'installing' ? 'ready' : input.state,
  });
  return toScene(island, standAt(island, input), input);
};

/** The scene of an island with these of its blocks standing and these lights on. */
export const toScene = (
  island: Island,
  { voxels, lamps }: { voxels: Uint8Array; lamps: Island['lamps'] },
  input: Pick<IslandSceneInput, 'state' | 'isNight' | 'isPlaying'>,
): IslandScene => {
  const isBroken = input.state === 'broken';
  const isLit = (input.isNight || Boolean(input.isPlaying)) && !isBroken;

  const columns = new Float32Array(ISLAND_COLUMNS * 4);

  for (let column = 0; column < ISLAND_COLUMNS; column++) {
    columns[column * 4] = island.lift[column] as number;
    columns[column * 4 + 1] = island.cut[column] as number;
  }

  const colors = new Float32Array(SCENE_LOOKS * BLOCK_KINDS * 3);
  colors.set(island.colors.flat().map((channel) => channel / 255));
  const dead = new Float32Array(SCENE_LOOKS);
  dead[0] = isBroken ? BROKEN_DEAD : 0;
  const glow = new Float32Array(SCENE_LOOKS);
  glow[0] = isLit ? 1 : 0;

  return {
    voxels,
    columns,
    colors,
    dead,
    glow,
    ...toLampData(
      isLit
        ? lamps.map(({ position, strength }) => [...position, strength])
        : [],
    ),
  };
};
