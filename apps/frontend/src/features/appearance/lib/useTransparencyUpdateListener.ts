import { createEffect, on } from 'solid-js';

import { useAppSettings } from '@/features/settings';
import { loadedData } from '@/shared/query';

import { useThemeContext } from '../model/themeContext';

export const useTransparencyUpdateListener = () => {
  const [_, { setIsActualTransparent, setTransparencyEnabled }] =
    useThemeContext();

  const appSettings = useAppSettings();

  createEffect(
    on(
      [
        () => loadedData(appSettings)?.isActualTransparent,
        () => loadedData(appSettings)?.transparent,
      ],
      ([isActualTransparent, transparent]) => {
        // Until the settings load the stored theme keeps its values: writing false meanwhile would
        // flash an opaque window on start.
        if (isActualTransparent === undefined || transparent === undefined) {
          return;
        }

        setIsActualTransparent(isActualTransparent);
        setTransparencyEnabled(transparent);
      },
    ),
  );
};
