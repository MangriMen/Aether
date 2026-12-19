import type { ColorMode, ConfigColorMode } from '@kobalte/core';
import type { Accessor } from 'solid-js';

import { makePersisted } from '@solid-primitives/storage';
import { createEffect, on, onCleanup } from 'solid-js';
import { createStore, produce } from 'solid-js/store';

import { logError } from '@/shared/log';

import type { Theme, ThemeConfig } from '../model/theme';
import type {
  ThemeContextActions,
  ThemeContextType,
  ThemeContextValue,
} from '../model/themeContext';
import type { UiFont } from '../model/uiFont';

import { migrateThemeContext } from '../model/migrateThemeContext';
import { isSystemTheme, THEME_TO_COLOR_MODE } from '../model/theme';
import {
  COLOR_MODE_CHANGE_DEBOUNCE_DELAY,
  DEFAULT_THEME_CONTEXT_VALUE,
} from '../model/themeConstants';
import { COLOR_MODE_TO_THEME_KEY } from '../model/themeContext';
import { useThemeContextDomSync } from './useDomThemeSync';
import { useGlobalColorMode } from './useGlobalColorMode';
import { useReducedMotionSync } from './useReducedMotionSync';

export const createThemeContext = (
  themeStateKey: Accessor<string>,
  themeAttribute: Accessor<string>,
  disableAnimationsAttribute: Accessor<string>,
  transparencyProperty: Accessor<string>,
): ThemeContextType => {
  const {
    state,
    setRawTheme,
    setTheme,
    setThemeByColorMode,
    setIsActualTransparent,
    setTransparencyEnabled,
    setTransparency,
    setDisableAnimations,
    setPrefersReducedMotion,
    setUiFont,
    setCustomFontFamily,
  } = createContext(themeStateKey);

  useThemeContextDomSync(
    state,
    themeAttribute,
    disableAnimationsAttribute,
    transparencyProperty,
  );

  useReducedMotionSync(setPrefersReducedMotion, setDisableAnimations);

  const { colorMode, setColorMode } = useGlobalColorMode();

  const resolveColorMode = (
    rawTheme: ThemeConfig,
  ): ConfigColorMode | undefined => THEME_TO_COLOR_MODE[rawTheme];

  const resolveTheme = (rawTheme: ThemeConfig): Theme => {
    if (isSystemTheme(rawTheme)) {
      return state[COLOR_MODE_TO_THEME_KEY[colorMode()]];
    }

    return rawTheme;
  };

  createEffect(
    on(
      [() => state.rawTheme, () => state.lightTheme, () => state.darkTheme],
      ([rawTheme]) => {
        const newColorMode = resolveColorMode(rawTheme);
        const newTheme = resolveTheme(rawTheme);

        if (newColorMode === undefined) {
          logError(`Can't resolve color mode ${rawTheme}`);
          return;
        }

        setColorMode(newColorMode);
        setTheme(newTheme);
      },
    ),
  );

  let prevThemeSet = 0;
  let trailingTimeout: ReturnType<typeof setTimeout> | undefined;

  onCleanup(() => clearTimeout(trailingTimeout));

  const setSystemTheme = () => {
    const rawTheme = state.rawTheme;

    if (isSystemTheme(rawTheme)) {
      setTheme(resolveTheme(rawTheme));
      prevThemeSet = performance.now();
    }
  };

  // Applies the first change at once and the last one of a burst after the delay,
  // so a quick back-and-forth of the system color mode still ends on the right theme.
  const setSystemThemeThrottled = () => {
    clearTimeout(trailingTimeout);

    const elapsed = performance.now() - prevThemeSet;

    if (elapsed > COLOR_MODE_CHANGE_DEBOUNCE_DELAY) {
      setSystemTheme();
      return;
    }

    trailingTimeout = setTimeout(
      setSystemTheme,
      COLOR_MODE_CHANGE_DEBOUNCE_DELAY - elapsed,
    );
  };

  createEffect(
    on([colorMode], () => {
      if (!isSystemTheme(state.rawTheme)) {
        return;
      }

      setSystemThemeThrottled();
    }),
  );

  const actions: ThemeContextActions = {
    setTheme: setRawTheme,
    setThemeByColorMode,
    setIsActualTransparent,
    setTransparencyEnabled,
    setTransparency,
    setDisableAnimations,
    setUiFont,
    setCustomFontFamily,
  };

  return [state, actions];
};

const deserializeThemeContext = (data: string): ThemeContextValue => {
  try {
    return migrateThemeContext(JSON.parse(data));
  } catch (err) {
    logError('Failed to read the stored theme', err);
    return { ...DEFAULT_THEME_CONTEXT_VALUE };
  }
};

const createContext = (themeStateKey: Accessor<string>) => {
  const [state, setState] = makePersisted(
    // A copy: the store writes into the object it is given.
    createStore<ThemeContextValue>({ ...DEFAULT_THEME_CONTEXT_VALUE }),
    {
      name: themeStateKey(),
      // The entry is migrated as it is read: an entry stored by an older version lacks the new
      // keys. A migration written into the store afterwards could read the defaults before the
      // stored entry lands and persist them over it.
      deserialize: deserializeThemeContext,
    },
  );

  const set = <K extends keyof ThemeContextValue>(
    key: K,
    value: ThemeContextValue[K],
  ) => {
    setState(
      produce((draft) => {
        draft[key] = value;
      }),
    );
  };

  const setRawTheme = (theme: ThemeConfig) => set('rawTheme', theme);

  const setTheme = (theme: Theme) => set('theme', theme);

  const setThemeByColorMode = (colorMode: ColorMode, theme: Theme) =>
    set(COLOR_MODE_TO_THEME_KEY[colorMode], theme);

  const setIsActualTransparent = (isActualTransparent: boolean) =>
    set('isActualTransparent', isActualTransparent);

  const setTransparencyEnabled = (isEnabled: boolean) =>
    set('transparencyEnabled', isEnabled);

  const setTransparency = (transparency: number) =>
    set('transparency', Math.max(Math.min(transparency, 1), 0));

  const setDisableAnimations = (disableAnimations: boolean) =>
    set('disableAnimations', disableAnimations);

  const setPrefersReducedMotion = (prefersReducedMotion: boolean) =>
    set('prefersReducedMotion', prefersReducedMotion);

  const setUiFont = (uiFont: UiFont) => set('uiFont', uiFont);

  const setCustomFontFamily = (customFontFamily: string) =>
    set('customFontFamily', customFontFamily);

  return {
    state,
    setRawTheme,
    setTheme,
    setThemeByColorMode,
    setIsActualTransparent,
    setTransparencyEnabled,
    setTransparency,
    setDisableAnimations,
    setPrefersReducedMotion,
    setUiFont,
    setCustomFontFamily,
  };
};
