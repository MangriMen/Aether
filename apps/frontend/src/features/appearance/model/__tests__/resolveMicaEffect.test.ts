import { describe, expect, it } from 'vitest';

import { resolveMicaEffect } from '../resolveMicaEffect';

describe('resolveMicaEffect', () => {
  it('leaves the shade to the system with the system theme', () => {
    expect(resolveMicaEffect('system', 'dark')).toBe('mica');
  });

  it('follows the color mode of a chosen theme', () => {
    expect(resolveMicaEffect('aether-light', 'light')).toBe('mica_light');
    expect(resolveMicaEffect('aether-dark', 'dark')).toBe('mica_dark');
  });
});
