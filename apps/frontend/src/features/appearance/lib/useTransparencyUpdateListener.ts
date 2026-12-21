import { createEffect } from 'solid-js';

import { useAppSettings } from '@/features/settings';

import { useThemeContext } from '../model/themeContext';

export const useTransparencyUpdateListener = () => {
  const [_, { setIsActualTransparent, setTransparencyEnabled }] =
    useThemeContext();

  const appSettings = useAppSettings();

  createEffect(
    // Above every boundary: the data is read only once there is an answer, or reading it would
    // suspend or throw the whole app. Until then the stored theme keeps its values: writing
    // false meanwhile would flash an opaque window on start. A refetch error keeps the answer.
    () =>
      appSettings.isSuccess || appSettings.isRefetchError
        ? ([
            appSettings.data!.isActualTransparent,
            appSettings.data!.transparent,
          ] as const)
        : undefined,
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
