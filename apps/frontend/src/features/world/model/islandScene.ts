import type { WorldState } from './world';

import { createIsland, type Island } from './island';
import { BASE_FLAG, ISLAND_COLUMNS, RAW_BLOCK } from './islandGrid';
import { getIslandInstallOrder } from './islandInstallOrder';

/** As many lamps as the drawing takes. */
export const MAX_LAMPS = 8;

/** Everything a picture of an island depends on, apart from its size. */
export interface IslandSceneInput {
  seed: number;
  secondsPlayed: number;
  state: WorldState;
  /** From 0 to 1, while installing. */
  progress: number;
  isNight: boolean;
}

/** An island standing still, as the drawing takes it. */
export interface IslandScene {
  /** A kind of block per cell, RAW_BLOCK for grey ground; 0 is air. */
  voxels: Uint8Array;
  /** Per column: lift, cut and two unused, a texel each. */
  columns: Float32Array;
  /** Three channels from 0 to 1 for every kind of block. */
  colors: Float32Array;
  /** x, y, z and strength of every light. */
  lamps: Float32Array;
  lampCount: number;
  /** The windows shine. */
  isLit: boolean;
  /** How much of its color a damaged island has lost. */
  dead: number;
}

const BROKEN_DEAD = 0.6;

/** The blocks that stand, and the lights that are on. */
const standAt = (island: Island, input: IslandSceneInput) => {
  if (input.state !== 'installing') {
    return {
      voxels: island.voxels.map((block) => block & ~BASE_FLAG),
      lamps: island.lamps,
    };
  }

  const order = getIslandInstallOrder(island, 'fall');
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
  const { voxels, lamps } = standAt(island, input);
  const isBroken = input.state === 'broken';
  const isLit = input.isNight && !isBroken;

  const columns = new Float32Array(ISLAND_COLUMNS * 4);

  for (let column = 0; column < ISLAND_COLUMNS; column++) {
    columns[column * 4] = island.lift[column] as number;
    columns[column * 4 + 1] = island.cut[column] as number;
  }

  const shining = isLit ? lamps.slice(0, MAX_LAMPS) : [];
  const lampData = new Float32Array(MAX_LAMPS * 4);
  shining.forEach(({ position, strength }, index) => {
    lampData.set([...position, strength], index * 4);
  });

  return {
    voxels,
    columns,
    colors: Float32Array.from(island.colors.flat(), (channel) => channel / 255),
    lamps: lampData,
    lampCount: shining.length,
    isLit,
    dead: isBroken ? BROKEN_DEAD : 0,
  };
};
