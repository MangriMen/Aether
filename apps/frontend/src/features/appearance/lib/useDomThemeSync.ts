import { createEffect } from 'solid-js';

import { DISABLE_ANIMATIONS_ATTRIBUTE } from '@/shared/utils';

import type { ThemeContextValue } from '../model/themeContext';

import {
  FONT_SANS_PROPERTY,
  THEME_ATTRIBUTE,
  TRANSPARENCY_PROPERTY,
} from '../model/themeConstants';
import {
  setAnimationDisabledToDocument,
  setFontSansToDocument,
  setThemeToDocument,
  setTransparencyToDocument,
} from '../model/themeDom';
import { resolveFontSans } from '../model/uiFont';

export const useThemeContextDomSync = (state: ThemeContextValue) => {
  createEffect(
    () => state.theme,
    (theme) => {
      setThemeToDocument(THEME_ATTRIBUTE, theme);
    },
  );

  createEffect(
    () => (state.isActualTransparent ? state.transparency : 1),
    (transparency) => {
      setTransparencyToDocument(TRANSPARENCY_PROPERTY, transparency);
    },
  );

  createEffect(
    () => resolveFontSans(state.uiFont, state.customFontFamily),
    (fontSans) => {
      setFontSansToDocument(FONT_SANS_PROPERTY, fontSans);
    },
  );

  createEffect(
    () => state.disableAnimations,
    (disabled) => {
      setAnimationDisabledToDocument(DISABLE_ANIMATIONS_ATTRIBUTE, disabled);
    },
  );
};
