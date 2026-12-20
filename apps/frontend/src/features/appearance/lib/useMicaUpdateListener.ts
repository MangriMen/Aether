import type { ColorMode } from '@kobalte/core/color-mode';

import { useColorMode } from '@kobalte/core/color-mode';
import { createEffect } from 'solid-js';

import {
  useAppSettings,
  useEditAppSettings,
  type WindowEffect,
} from '@/features/settings';
import { loadedData } from '@/shared/query';
import { debounce } from '@/shared/utils';

import { isSystemTheme } from '../model/theme';
import { useThemeContext } from '../model/themeContext';

export const useMicaUpdateListener = () => {
  const { colorMode } = useColorMode();

  const [theme] = useThemeContext();

  const appSettings = useAppSettings();
  const updateAppSettings = useEditAppSettings({ silent: true });

  const updateMicaDebounced = debounce(
    (rawTheme: string, colorMode: ColorMode) => {
      const window_effect = loadedData(appSettings)?.windowEffect;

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

  createEffect(
    () => [theme.rawTheme, colorMode()] as const,
    ([rawTheme, colorMode]) => {
      updateMicaDebounced(rawTheme, colorMode);
    },
  );
};
