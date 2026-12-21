import { createEffect, type Accessor } from 'solid-js';

import type { ThemeContextValue } from '../model/themeContext';

import { FONT_SANS_PROPERTY } from '../model/themeConstants';
import {
  setAnimationDisabledToDocument,
  setFontSansToDocument,
  setThemeToDocument,
  setTransparencyToDocument,
} from '../model/themeDom';
import { resolveFontSans } from '../model/uiFont';

export const useThemeContextDomSync = (
  state: ThemeContextValue,
  themeAttribute: Accessor<string>,
  disableAnimationsAttribute: Accessor<string>,
  transparencyProperty: Accessor<string>,
) => {
  createEffect(
    () => ({ attribute: themeAttribute(), theme: state.theme }),
    ({ attribute, theme }) => {
      setThemeToDocument(attribute, theme);
    },
  );

  createEffect(
    () => ({
      property: transparencyProperty(),
      transparency: state.isActualTransparent ? state.transparency : 1,
    }),
    ({ property, transparency }) => {
      setTransparencyToDocument(property, transparency);
    },
  );

  createEffect(
    () => resolveFontSans(state.uiFont, state.customFontFamily),
    (fontSans) => {
      setFontSansToDocument(FONT_SANS_PROPERTY, fontSans);
    },
  );

  createEffect(
    () => ({
      attribute: disableAnimationsAttribute(),
      disabled: state.disableAnimations,
    }),
    ({ attribute, disabled }) => {
      setAnimationDisabledToDocument(attribute, disabled);
    },
  );
};
