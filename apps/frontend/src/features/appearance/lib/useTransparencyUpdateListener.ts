import { createEffect } from 'solid-js';

import { useAnsweredAppSettings } from '@/features/settings';

import { useThemeContext } from '../model/themeContext';

export const useTransparencyUpdateListener = () => {
  const [_, { setIsActualTransparent, setTransparencyEnabled }] =
    useThemeContext();

  const appSettings = useAnsweredAppSettings();

  // Until the settings answer the stored theme keeps its values: writing false meanwhile would
  // flash an opaque window on start. A refetch that ends may write the same values again.
  // One effect for both: an effect per value that writes its own result into the theme store
  // is a relay Solid warns about (EFFECT_RELAY_TEAR).
  createEffect(
    () => {
      const settings = appSettings();

      return settings
        ? ([settings.isActualTransparent, settings.transparent] as const)
        : undefined;
    },
    (values) => {
      if (!values) {
        return;
      }

      const [isActualTransparent, transparent] = values;

      setIsActualTransparent(isActualTransparent);
      setTransparencyEnabled(transparent);
    },
  );
};
