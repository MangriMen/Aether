import type { ColorMode } from '@kobalte/core/color-mode';

import type { WindowEffect } from '@/features/settings';

import { isSystemTheme, type ThemeConfig } from './theme';

/** The system theme lets Windows pick the shade; a chosen theme fixes it to its color mode. */
export const resolveMicaEffect = (
  rawTheme: ThemeConfig,
  colorMode: ColorMode,
): WindowEffect => (isSystemTheme(rawTheme) ? 'mica' : `mica_${colorMode}`);
