import type { ColorMode } from '@kobalte/core/color-mode';

import { createContext, useContext } from 'solid-js';

import type { Theme, ThemeConfig } from './theme';
import type { UiFont } from './uiFont';

export type ThemeContextValue = {
  theme: Theme;
  rawTheme: ThemeConfig;
  lightTheme: Theme;
  darkTheme: Theme;
  isActualTransparent: boolean;
  transparencyEnabled: boolean;
  transparency: number;
  disableAnimations: boolean;
  prefersReducedMotion: boolean;
  uiFont: UiFont;
  customFontFamily: string;
};

export type ThemeContextActions = {
  setTheme: (theme: ThemeConfig) => void;
  setThemeByColorMode: (colorMode: ColorMode, theme: Theme) => void;
  setIsActualTransparent: (isActualTransparent: boolean) => void;
  setTransparencyEnabled: (isEnabled: boolean) => void;
  setTransparency: (transparency: number) => void;
  setDisableAnimations: (disableAnimations: boolean) => void;
  setUiFont: (uiFont: UiFont) => void;
  setCustomFontFamily: (customFontFamily: string) => void;
};

export type ThemeContextType = [ThemeContextValue, ThemeContextActions];

// A `null` default keeps our own error: Solid 2 throws its generic one for a context without default
export const ThemeContext = createContext<ThemeContextType | null>(null);

export const useThemeContext = () => {
  const value = useContext(ThemeContext);

  if (!value) {
    throw new Error('Missing context Provider');
  }

  return value;
};

export const COLOR_MODE_TO_THEME_KEY: Record<
  ColorMode,
  Extract<keyof ThemeContextValue, 'lightTheme' | 'darkTheme'>
> = {
  light: 'lightTheme',
  dark: 'darkTheme',
};
