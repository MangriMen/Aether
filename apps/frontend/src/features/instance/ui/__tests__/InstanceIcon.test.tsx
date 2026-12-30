import { describe, expect, it } from 'vitest';

import { renderWithLanguage } from '@/test/renderWithLanguage';

import { InstanceIcon } from '../InstanceIcon';

const getCube = (host: HTMLElement) =>
  host.querySelector('[data-world-fallback]');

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
});
