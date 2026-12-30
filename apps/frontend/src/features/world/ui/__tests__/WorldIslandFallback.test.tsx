import { describe, expect, it } from 'vitest';

import { renderWithLanguage } from '@/test/renderWithLanguage';

import { WorldIsland } from '../WorldIsland';

describe('WorldIsland without WebGL2', () => {
  // jsdom has no WebGL2.
  it('should_show_an_icon_on_the_color_of_the_world_instead_of_a_canvas', () => {
    const { host } = renderWithLanguage(() => (
      <WorldIsland seed={1} state='ready' secondsPlayed={0} progress={0} />
    ));

    const fallback = host.querySelector<HTMLElement>('[data-world-fallback]');

    expect(fallback?.style.backgroundColor).toMatch(/^rgb/);
    expect(fallback?.querySelector('svg')).not.toBeNull();
    expect(host.querySelector('canvas')).toBeNull();
  });
});
