import type { ColorMode } from '@kobalte/core/color-mode';

import { createRequiredContext } from '@/shared/utils';

import type { IslandMotion } from './islandMotion';
import type { Theme, ThemeConfig } from './theme';
import type { UiFont } from './uiFont';

export type ThemeContextValue = {
  theme: Theme;
  rawTheme: ThemeConfig;
  lightTheme: Theme;
  darkTheme: Theme;
  isActualTransparent: boolean;
  transparency: number;
  disableAnimations: boolean;
  prefersReducedMotion: boolean;
  uiFont: UiFont;
  customFontFamily: string;
  islandMotion: IslandMotion;
};

export type ThemeContextActions = {
  setTheme: (theme: ThemeConfig) => void;
  setThemeByColorMode: (colorMode: ColorMode, theme: Theme) => void;
  setIsActualTransparent: (isActualTransparent: boolean) => void;
  setTransparency: (transparency: number) => void;
  setDisableAnimations: (disableAnimations: boolean) => void;
  setUiFont: (uiFont: UiFont) => void;
  setCustomFontFamily: (customFontFamily: string) => void;
  setIslandMotion: (islandMotion: IslandMotion) => void;
};

export type ThemeContextType = [ThemeContextValue, ThemeContextActions];

export const [ThemeContext, useThemeContext] =
  createRequiredContext<ThemeContextType>('Missing context Provider');

export const COLOR_MODE_TO_THEME_KEY: Record<
  ColorMode,
  Extract<keyof ThemeContextValue, 'lightTheme' | 'darkTheme'>
> = {
  light: 'lightTheme',
  dark: 'darkTheme',
};
