import { describe, expect, it } from 'vitest';

import { migrateThemeContext } from '../migrateThemeContext';
import { DEFAULT_THEME_CONTEXT_VALUE } from '../themeConstants';

describe('migrateThemeContext', () => {
  it('returns the defaults for a missing or non-object value', () => {
    expect(migrateThemeContext(undefined)).toEqual(DEFAULT_THEME_CONTEXT_VALUE);
    expect(migrateThemeContext('dark')).toEqual(DEFAULT_THEME_CONTEXT_VALUE);
    // A copy: the theme store writes into the object it is given.
    expect(migrateThemeContext(null)).not.toBe(DEFAULT_THEME_CONTEXT_VALUE);
  });

  it('keeps stored values of the right type', () => {
    const result = migrateThemeContext({
      transparency: 0.5,
      disableAnimations: true,
    });

    expect(result.transparency).toBe(0.5);
    expect(result.disableAnimations).toBe(true);
  });

  it('replaces a value of the wrong type with the default', () => {
    const result = migrateThemeContext({
      transparency: 'opaque',
      disableAnimations: 1,
      theme: 42,
    });

    expect(result.transparency).toBe(DEFAULT_THEME_CONTEXT_VALUE.transparency);
    expect(result.disableAnimations).toBe(
      DEFAULT_THEME_CONTEXT_VALUE.disableAnimations,
    );
    expect(result.theme).toBe(DEFAULT_THEME_CONTEXT_VALUE.theme);
  });

  it('keeps a known island motion and drops an unknown one', () => {
    expect(migrateThemeContext({ islandMotion: 'off' }).islandMotion).toBe(
      'off',
    );
    expect(migrateThemeContext({ islandMotion: 'spin' }).islandMotion).toBe(
      DEFAULT_THEME_CONTEXT_VALUE.islandMotion,
    );
  });

  it('gives the full island motion by default and keeps an earlier choice', () => {
    expect(migrateThemeContext({}).islandMotion).toBe('full');
    expect(migrateThemeContext({ islandMotion: 'swap' }).islandMotion).toBe(
      'swap',
    );
  });

  it('takes an earlier island motion for a choice unless it is the default', () => {
    const isChosen = (stored: object) =>
      migrateThemeContext(stored).isIslandMotionChosen;

    expect(isChosen({ islandMotion: 'swap' })).toBe(true);
    expect(isChosen({ islandMotion: 'off' })).toBe(true);
    expect(isChosen({ islandMotion: 'full' })).toBe(false);
    expect(isChosen({})).toBe(false);
    expect(isChosen({ islandMotion: 'full', isIslandMotionChosen: true })).toBe(
      true,
    );
  });

  it('keeps a known install style and gives one to a save without it', () => {
    expect(migrateThemeContext({ installStyle: 'set' }).installStyle).toBe(
      'set',
    );
    expect(migrateThemeContext({ islandMotion: 'off' }).installStyle).toBe(
      'fall',
    );
    expect(migrateThemeContext({ installStyle: 'melt' }).installStyle).toBe(
      'fall',
    );
  });

  it('keeps a known interface font and drops an unknown one', () => {
    expect(
      migrateThemeContext({ uiFont: 'inter', customFontFamily: 'Fira Sans' }),
    ).toMatchObject({ uiFont: 'inter', customFontFamily: 'Fira Sans' });
    expect(migrateThemeContext({ uiFont: 'comic' }).uiFont).toBe(
      DEFAULT_THEME_CONTEXT_VALUE.uiFont,
    );
  });
});
