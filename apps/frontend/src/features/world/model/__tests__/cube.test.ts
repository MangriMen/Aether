import { describe, expect, it } from 'vitest';

import type { InstallStyle } from '../world';

import { createCube, type CubeInput } from '../cube';
import { CUBE_VOLUME } from '../cubeGrid';
import { getCubeInstallOrder } from '../cubeInstallOrder';
import { getSeedFromId } from '../seed';

const SEEDS = Array.from({ length: 40 }, (_, i) => getSeedFromId(`id-${i}`));
const STYLES: InstallStyle[] = ['fall', 'set'];

const cube = (seed: number, state: 'ready' | 'absent' | 'broken') =>
  createCube({ seed, secondsPlayed: 36_000, state, isNight: false });

describe('createCube', () => {
  it('should_give_the_same_cube_when_the_seed_is_the_same', () => {
    expect(cube(7, 'ready')).toEqual(cube(7, 'ready'));

    for (const style of STYLES) {
      expect(getCubeInstallOrder(7, style)).toEqual(
        getCubeInstallOrder(7, style),
      );
    }
  });

  it('should_give_different_cubes_when_the_seeds_differ', () => {
    const cubes = SEEDS.map((seed) => cube(seed, 'ready').voxels.join());

    expect(new Set(cubes).size).toBe(SEEDS.length);
  });

  it('should_differ_from_a_ready_cube_when_broken_or_not_installed', () => {
    const ready = cube(7, 'ready').voxels;

    expect(cube(7, 'broken').voxels).not.toEqual(ready);
    expect(cube(7, 'absent').voxels).not.toEqual(ready);
  });

  it('should_keep_its_size_when_the_seed_and_the_state_vary', () => {
    const inputs: CubeInput[] = SEEDS.flatMap((seed) => {
      const common = { seed, secondsPlayed: 2_000_000, isNight: true };

      return [
        { ...common, state: 'ready' },
        { ...common, state: 'broken' },
        { ...common, state: 'installing', progress: 0.5, style: 'set' },
      ] as const;
    });

    for (const input of inputs) {
      expect(createCube(input).voxels).toHaveLength(CUBE_VOLUME ** 3 * 4);
    }
  });

  it('should_place_every_block_once_when_the_install_order_is_drawn', () => {
    const all = Array.from({ length: 512 }, (_, i) => i);

    for (const seed of SEEDS) {
      for (const style of STYLES) {
        const order = getCubeInstallOrder(seed, style);

        expect([...order].sort((a, b) => a - b)).toEqual(all);
      }
    }
  });
});
