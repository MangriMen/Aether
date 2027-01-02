import { describe, expect, it } from 'vitest';

import { getSeedFromId, getWorldColor } from '@/features/world';
import { renderWithLanguage } from '@/test/renderWithLanguage';

import type { BrokenInstance } from '../../model/brokenInstance';

import { BrokenInstanceTile } from '../BrokenInstanceTile';
import { InstanceIcon } from '../InstanceIcon';

const getCube = (host: HTMLElement) =>
  host.querySelector('[data-world-fallback]');

const getCubeColor = (host: HTMLElement) =>
  (getCube(host) as HTMLElement).style.backgroundColor;

/** As the DOM writes it. */
const colorOf = (seed: number) => {
  const probe = document.createElement('div');
  probe.style.backgroundColor = getWorldColor(seed);
  return probe.style.backgroundColor;
};

describe('InstanceIcon', () => {
  it('should_show_the_own_picture_and_no_cube_when_there_is_one', () => {
    const { host } = renderWithLanguage(() => (
      <InstanceIcon id='one' src='picture.png' />
    ));

    expect(host.querySelector('img')?.getAttribute('src')).toBe('picture.png');
    expect(getCube(host)).toBeNull();
  });

  it('should_show_the_plain_icon_when_there_is_no_id', () => {
    const { host } = renderWithLanguage(() => <InstanceIcon />);

    expect(host.querySelector('svg')).not.toBeNull();
    expect(getCube(host)).toBeNull();
  });

  // jsdom has no WebGL2.
  it('should_show_an_icon_on_the_color_of_the_world_when_there_is_no_webgl', () => {
    const { host } = renderWithLanguage(() => <InstanceIcon id='one' />);
    const cube = getCube(host) as HTMLElement;

    expect(cube.style.backgroundColor).toMatch(/^rgb/);
    expect(cube.querySelector('svg')).not.toBeNull();
  });

  // Zero is a number of its own, not a missing one.
  it.each([0, 7])(
    'should_show_the_stored_cube_when_the_instance_has_one_%i',
    (cubeSeed) => {
      expect(colorOf(cubeSeed)).not.toBe(colorOf(getSeedFromId('two')));

      const { host } = renderWithLanguage(() => (
        <InstanceIcon id='two' cubeSeed={cubeSeed} />
      ));

      expect(getCubeColor(host)).toBe(colorOf(cubeSeed));
    },
  );

  it('should_show_the_cube_of_the_id_when_none_is_stored', () => {
    const { host } = renderWithLanguage(() => (
      <InstanceIcon id='one' cubeSeed={null} />
    ));

    expect(getCubeColor(host)).toBe(colorOf(getSeedFromId('one')));
  });

  it('should_show_the_stored_cube_when_the_instance_is_broken', () => {
    const instance = {
      id: 'one',
      cubeSeed: 0,
      reason: { code: 'INVALID_RECORD' },
    } as unknown as BrokenInstance;

    const { host } = renderWithLanguage(() => (
      <BrokenInstanceTile instance={instance} />
    ));

    expect(getCubeColor(host)).toBe(colorOf(0));
  });
});
