import type { ColorMode, ConfigColorMode } from '@kobalte/core/color-mode';

import { leadingAndTrailing, throttle } from '@solid-primitives/scheduled';
import { makePersisted } from '@solid-primitives/storage';
import { createEffect, createStore, untrack } from 'solid-js';

import { logError } from '@/shared/log';

import type { StoredInstallStyle } from '../model/installStyle';
import type { IslandMotion } from '../model/islandMotion';
import type { Theme, ThemeConfig } from '../model/theme';
import type {
  ThemeContextActions,
  ThemeContextType,
  ThemeContextValue,
} from '../model/themeContext';
import type { UiFont } from '../model/uiFont';

import { deserializeThemeContext } from '../model/migrateThemeContext';
import { stopUnfinishedPageFlights } from '../model/pageFlightMark';
import { isSystemTheme, THEME_TO_COLOR_MODE } from '../model/theme';
import {
  COLOR_MODE_CHANGE_THROTTLE_DELAY,
  DEFAULT_THEME_CONTEXT_VALUE,
  THEME_STATE_LS_KEY,
} from '../model/themeConstants';
import { COLOR_MODE_TO_THEME_KEY } from '../model/themeContext';
import { useThemeContextDomSync } from './useDomThemeSync';
import { useGlobalColorMode } from './useGlobalColorMode';
import { useReducedMotionSync } from './useReducedMotionSync';

export const createThemeContext = (): ThemeContextType => {
  const {
    state,
    setRawTheme,
    setTheme,
    setThemeByColorMode,
    setIsActualTransparent,
    setTransparency,
    setDisableAnimations,
    setPrefersReducedMotion,
    setUiFont,
    setCustomFontFamily,
    setIslandMotion,
    setInstallStyle,
    setPageFlights,
  } = createContext();

  useThemeContextDomSync(state);

  useReducedMotionSync(state, setPrefersReducedMotion, setDisableAnimations);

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
    () => [state.rawTheme, state.lightTheme, state.darkTheme] as const,
    ([rawTheme]) => {
      const newColorMode = resolveColorMode(rawTheme);
      // The color mode is read, not followed: its changes are applied below, throttled.
      const newTheme = untrack(() => resolveTheme(rawTheme));

      if (newColorMode === undefined) {
        logError(`Can't resolve color mode ${rawTheme}`);
        return;
      }

      setColorMode(newColorMode);
      setTheme(newTheme);
    },
  );

  // Runs in the effect below and in a timer: reads the theme of the moment, follows nothing.
  const setSystemTheme = () =>
    untrack(() => {
      const rawTheme = state.rawTheme;

      if (isSystemTheme(rawTheme)) {
        setTheme(resolveTheme(rawTheme));
      }
    });

  // Applies the first change at once and the last one of a burst after the delay,
  // so a quick back-and-forth of the system color mode still ends on the right theme.
  const setSystemThemeThrottled = leadingAndTrailing(
    throttle,
    setSystemTheme,
    COLOR_MODE_CHANGE_THROTTLE_DELAY,
  );

  createEffect(
    () => {
      colorMode();
      return untrack(() => isSystemTheme(state.rawTheme));
    },
    (isSystem) => {
      if (isSystem) {
        setSystemThemeThrottled();
      }
    },
  );

  const actions: ThemeContextActions = {
    setTheme: setRawTheme,
    setThemeByColorMode,
    setIsActualTransparent,
    setTransparency,
    setDisableAnimations,
    setUiFont,
    setCustomFontFamily,
    setIslandMotion,
    setInstallStyle,
    setPageFlights,
  };

  return [state, actions];
};

const createContext = () => {
  stopUnfinishedPageFlights();

  const [state, setState] = makePersisted(
    // A copy: the store writes into the object it is given.
    createStore<ThemeContextValue>({ ...DEFAULT_THEME_CONTEXT_VALUE }),
    {
      name: THEME_STATE_LS_KEY,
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
    setState((draft) => {
      draft[key] = value;
    });
  };

  const setRawTheme = (theme: ThemeConfig) => set('rawTheme', theme);

  const setTheme = (theme: Theme) => set('theme', theme);

  const setThemeByColorMode = (colorMode: ColorMode, theme: Theme) =>
    set(COLOR_MODE_TO_THEME_KEY[colorMode], theme);

  const setIsActualTransparent = (isActualTransparent: boolean) =>
    set('isActualTransparent', isActualTransparent);

  const setTransparency = (transparency: number) =>
    set('transparency', Math.max(Math.min(transparency, 1), 0));

  const setDisableAnimations = (disableAnimations: boolean) =>
    set('disableAnimations', disableAnimations);

  const setPrefersReducedMotion = (prefersReducedMotion: boolean) =>
    set('prefersReducedMotion', prefersReducedMotion);

  const setUiFont = (uiFont: UiFont) => set('uiFont', uiFont);

  const setCustomFontFamily = (customFontFamily: string) =>
    set('customFontFamily', customFontFamily);

  const setIslandMotion = (islandMotion: IslandMotion) => {
    set('islandMotion', islandMotion);
    set('isIslandMotionChosen', true);
  };

  const setInstallStyle = (installStyle: StoredInstallStyle) =>
    set('installStyle', installStyle);

  const setPageFlights = (pageFlights: boolean) => {
    set('pageFlights', pageFlights);
    set('isPageFlightsStopped', false);
  };

  return {
    state,
    setRawTheme,
    setTheme,
    setThemeByColorMode,
    setIsActualTransparent,
    setTransparency,
    setDisableAnimations,
    setPrefersReducedMotion,
    setUiFont,
    setCustomFontFamily,
    setIslandMotion,
    setInstallStyle,
    setPageFlights,
  };
};
