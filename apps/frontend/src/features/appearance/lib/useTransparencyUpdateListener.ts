import { createEffect } from 'solid-js';

import { useAppSettings } from '@/features/settings';

import { useThemeContext } from '../model/themeContext';

export const useTransparencyUpdateListener = () => {
  const [_, { setIsActualTransparent, setTransparencyEnabled }] =
    useThemeContext();

  const appSettings = useAppSettings();

  createEffect(
    () =>
      [
        appSettings.data?.isActualTransparent,
        appSettings.data?.transparent,
      ] as const,
    ([isActualTransparent, transparent]) => {
      // Until the settings load the stored theme keeps its values: writing false meanwhile would
      // flash an opaque window on start.
      if (isActualTransparent === undefined || transparent === undefined) {
        return;
      }

      setIsActualTransparent(isActualTransparent);
      setTransparencyEnabled(transparent);
    },
  );
};
