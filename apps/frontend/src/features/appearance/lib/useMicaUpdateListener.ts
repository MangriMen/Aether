import type { ColorMode } from '@kobalte/core/color-mode';

import { useColorMode } from '@kobalte/core/color-mode';
import { createEffect } from 'solid-js';

import {
  useAppSettings,
  useEditAppSettings,
  type WindowEffect,
} from '@/features/settings';
import { debounce } from '@/shared/utils';

import { isSystemTheme } from '../model/theme';
import { useThemeContext } from '../model/themeContext';

export const useMicaUpdateListener = () => {
  const { colorMode } = useColorMode();

  const [theme] = useThemeContext();

  const appSettings = useAppSettings();
  const updateAppSettings = useEditAppSettings({ silent: true });

  // Above every boundary: the data is read only once there is an answer, or reading it would
  // suspend or throw the whole app. A refetch error keeps the answer.
  const loadedWindowEffect = () =>
    appSettings.isSuccess || appSettings.isRefetchError
      ? appSettings.data!.windowEffect
      : undefined;

  const updateMicaDebounced = debounce(
    (
      rawTheme: string,
      colorMode: ColorMode,
      window_effect: WindowEffect | undefined,
    ) => {
      if (
        window_effect !== 'mica' &&
        window_effect !== 'mica_dark' &&
        window_effect !== 'mica_light'
      ) {
        return;
      }

      const next: WindowEffect = isSystemTheme(rawTheme)
        ? 'mica'
        : `mica_${colorMode}`;

      // Mutating on every start would rewrite the settings file for nothing.
      if (next === window_effect) {
        return;
      }

      void updateAppSettings.mutate({ windowEffect: next });
    },
    50,
  );

  // The effect follows the setting too: settings that answer after the start are still matched
  // to the theme, not only on its next change. The write it makes comes back equal and stops.
  createEffect(
    () => [theme.rawTheme, colorMode(), loadedWindowEffect()] as const,
    ([rawTheme, colorMode, windowEffect]) => {
      updateMicaDebounced(rawTheme, colorMode, windowEffect);
    },
  );
};
