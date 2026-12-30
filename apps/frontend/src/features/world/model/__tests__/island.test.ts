import { describe, expect, it } from 'vitest';

import type { WorldState } from '../world';

import { createIsland } from '../island';
import {
  BASE_FLAG,
  BLOCK,
  ISLAND_COLUMNS,
  ISLAND_DEPTH,
  ISLAND_HEIGHT,
  ISLAND_WIDTH,
  type BuildingKind,
  type Point3,
} from '../islandGrid';
import { getIslandInstallOrder } from '../islandInstallOrder';
import { getSeedFromId } from '../seed';

const SEEDS = Array.from({ length: 40 }, (_, i) => getSeedFromId(`id-${i}`));
const HOURS_OF_LEVELS = [0, 2, 20, 100, 500];
const HOMES: BuildingKind[] = ['house', 'tower', 'windmill', 'lighthouse'];

const island = (seed: number, state: WorldState = 'ready', hours = 100) =>
  createIsland({ seed, secondsPlayed: hours * 3600, state });

const isInside = ([x, y, z]: Point3): boolean =>
  x >= 0 &&
  x < ISLAND_WIDTH &&
  y >= 0 &&
  y < ISLAND_DEPTH &&
  z >= 0 &&
  z < ISLAND_HEIGHT;

describe('createIsland', () => {
  it('should_give_the_same_island_when_the_seed_is_the_same', () => {
    expect(island(7)).toEqual(island(7));
    expect(island(7, 'broken')).toEqual(island(7, 'broken'));

    for (const style of ['fall', 'set'] as const) {
      expect(getIslandInstallOrder(island(7), style)).toEqual(
        getIslandInstallOrder(island(7), style),
      );
    }
  });

  it('should_give_different_islands_when_the_seeds_differ', () => {
    const islands = SEEDS.map((seed) => island(seed).voxels.join());

    expect(new Set(islands).size).toBe(SEEDS.length);
  });

  it('should_lose_nothing_that_stands_when_played_longer', () => {
    const kinds: BuildingKind[][] = [
      HOMES,
      ['bridge'],
      ['boat'],
      ['field'],
      ['lampPost'],
    ];

    for (const seed of SEEDS) {
      const levels = HOURS_OF_LEVELS.map(
        (hours) => island(seed, 'ready', hours).buildings,
      );

      for (const group of kinds) {
        const counts = levels.map(
          (buildings) =>
            buildings.filter(({ kind }) => group.includes(kind)).length,
        );

        expect(counts).toEqual([...counts].sort((a, b) => a - b));

        if (group === HOMES) {
          expect(counts.at(-1)).toBeGreaterThan(counts[0] as number);
        }
      }
    }
  });

  it('should_differ_from_a_ready_island_when_broken_or_not_installed', () => {
    const ready = island(7);
    const broken = island(7, 'broken');
    const absent = island(7, 'absent');

    expect(broken.voxels).not.toEqual(ready.voxels);
    expect(broken.lift).not.toEqual(ready.lift);
    expect(broken.buildings).toEqual([]);
    expect(broken.lamps).toEqual([]);
    expect(absent.voxels).not.toEqual(ready.voxels);
    expect(absent.voxels.every((block) => !block || block & BASE_FLAG)).toBe(
      true,
    );
    expect(absent.buildings).toEqual([]);
  });

  it('should_stay_within_bounds_when_the_seed_and_the_state_vary', () => {
    for (const seed of SEEDS) {
      for (const state of ['ready', 'broken', 'absent'] as const) {
        const { voxels, heights, lamps, buildings } = island(seed, state, 500);
        const positions = [...lamps, ...buildings].map((it) => it.position);
        const kinds = voxels.map((block) => block & ~BASE_FLAG & 31);

        expect(voxels).toHaveLength(ISLAND_COLUMNS * ISLAND_HEIGHT);
        expect(heights).toHaveLength(ISLAND_COLUMNS);
        expect(Math.max(...heights)).toBeLessThanOrEqual(14);
        expect(Math.max(...kinds)).toBeLessThanOrEqual(BLOCK.dark);
        expect(positions.filter((position) => !isInside(position))).toEqual([]);
      }
    }
  });

  it('should_place_everything_within_the_install_when_the_order_is_drawn', () => {
    for (const seed of SEEDS) {
      for (const style of ['fall', 'set'] as const) {
        const { blocks } = getIslandInstallOrder(island(seed), style);

        expect(Math.min(...blocks)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...blocks)).toBeLessThanOrEqual(1);
      }
    }
  });
});
