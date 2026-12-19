import { logError } from '@/shared/log';

import type { ThemeContextValue } from './themeContext';

import { DEFAULT_THEME_CONTEXT_VALUE } from './themeConstants';
import { isUiFont } from './uiFont';

export const migrateThemeContext = (value: unknown): ThemeContextValue => {
  const defaults = DEFAULT_THEME_CONTEXT_VALUE;

  if (value === null || value === undefined || typeof value !== 'object') {
    return DEFAULT_THEME_CONTEXT_VALUE;
  }

  const stored = value as Record<string, unknown>;

  // A hand-edited or damaged entry must not put a value of the wrong type into the theme.
  const pick = <K extends keyof ThemeContextValue>(key: K) => {
    const candidate = stored[key];

    return typeof candidate === typeof defaults[key]
      ? (candidate as ThemeContextValue[K])
      : defaults[key];
  };

  return {
    theme: pick('theme'),
    rawTheme: pick('rawTheme'),
    lightTheme: pick('lightTheme'),
    darkTheme: pick('darkTheme'),
    isActualTransparent: pick('isActualTransparent'),
    transparencyEnabled: pick('transparencyEnabled'),
    transparency: pick('transparency'),
    disableAnimations: pick('disableAnimations'),
    prefersReducedMotion: pick('prefersReducedMotion'),
    uiFont: isUiFont(stored.uiFont) ? stored.uiFont : defaults.uiFont,
    customFontFamily: pick('customFontFamily'),
  };
};

/** The stored entry, migrated as it is read; one that cannot be read gives the defaults. */
export const deserializeThemeContext = (data: string): ThemeContextValue => {
  try {
    return migrateThemeContext(JSON.parse(data));
  } catch (err) {
    logError('Failed to read the stored theme', err);
    return { ...DEFAULT_THEME_CONTEXT_VALUE };
  }
};
