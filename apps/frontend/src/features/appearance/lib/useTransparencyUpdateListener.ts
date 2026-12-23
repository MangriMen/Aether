import { createEffect } from 'solid-js';

import { useAnsweredAppSettings } from '@/features/settings';

import { useThemeContext } from '../model/themeContext';

export const useTransparencyUpdateListener = () => {
  const [_, { setIsActualTransparent }] = useThemeContext();

  const appSettings = useAnsweredAppSettings();

  // Until the settings answer the stored theme keeps its value: writing false meanwhile would
  // flash an opaque window on start.
  createEffect(
    () => appSettings()?.isActualTransparent,
    (isActualTransparent) => {
      if (isActualTransparent !== undefined) {
        setIsActualTransparent(isActualTransparent);
      }
    },
  );
};
