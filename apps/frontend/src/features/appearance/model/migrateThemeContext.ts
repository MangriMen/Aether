import { logError } from '@/shared/log';
import { isNil } from '@/shared/utils';

import type { ThemeContextValue } from './themeContext';

import { isInstallStyle } from './installStyle';
import { isIslandMotion } from './islandMotion';
import { DEFAULT_THEME_CONTEXT_VALUE } from './themeConstants';
import { isUiFont } from './uiFont';

export const migrateThemeContext = (value: unknown): ThemeContextValue => {
  const defaults = DEFAULT_THEME_CONTEXT_VALUE;

  if (isNil(value) || typeof value !== 'object') {
    return { ...defaults };
  }

  const stored = value as Record<string, unknown>;

  // A hand-edited or damaged entry must not put a value of the wrong type into the theme.
  const pick = <K extends keyof ThemeContextValue>(key: K) => {
    const candidate = stored[key];

    return typeof candidate === typeof defaults[key]
      ? (candidate as ThemeContextValue[K])
      : defaults[key];
  };

  const islandMotion = isIslandMotion(stored.islandMotion)
    ? stored.islandMotion
    : defaults.islandMotion;

  return {
    theme: pick('theme'),
    rawTheme: pick('rawTheme'),
    lightTheme: pick('lightTheme'),
    darkTheme: pick('darkTheme'),
    isActualTransparent: pick('isActualTransparent'),
    transparency: pick('transparency'),
    disableAnimations: pick('disableAnimations'),
    prefersReducedMotion: pick('prefersReducedMotion'),
    uiFont: isUiFont(stored.uiFont) ? stored.uiFont : defaults.uiFont,
    customFontFamily: pick('customFontFamily'),
    islandMotion,
    // Saves older than the flag: only a choice could have put another value than the default.
    isIslandMotionChosen:
      pick('isIslandMotionChosen') || islandMotion !== defaults.islandMotion,
    installStyle: isInstallStyle(stored.installStyle)
      ? stored.installStyle
      : defaults.installStyle,
    pageFlights: pick('pageFlights'),
    isPageFlightsStopped: pick('isPageFlightsStopped'),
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
