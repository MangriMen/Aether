import { createSignal, onCleanup } from 'solid-js';

import { getTranslatedError, isLauncherError } from '@/features/errors';
import { pickInstanceIcon } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';

import {
  clearInstanceIconPreview,
  previewInstanceIcon,
} from '../api/iconPreview';

/**
 * The own picture of an instance that does not exist yet. The core holds one preview, so it is
 * cleared when the form goes away with its dialog, not when the creation answers: that comes
 * after the game is installed, by when the preview may belong to another form.
 */
export const createInstanceIcon = () => {
  const [{ t }] = useTranslation();

  const [icon, setIcon] = createSignal<{ path: string; url: string }>();
  const [error, setError] = createSignal<string>();

  let latest = 0;
  let removedAt = 0;
  let isGone = false;

  const clearPreview = () => {
    clearInstanceIconPreview().catch((err: unknown) => {
      logError('Failed to clear the icon preview:', err);
    });
  };

  onCleanup(() => {
    isGone = true;

    if (latest > 0) {
      clearPreview();
    }
  });

  const show = async (path: string) => {
    const request = ++latest;

    try {
      const url = await previewInstanceIcon(path);

      // An older pick may still be what the core holds, when the newer file was refused.
      if (url === null || request <= removedAt || isGone) {
        return;
      }

      setIcon({ path, url });

      if (request === latest) {
        setError(undefined);
      }
    } catch (err) {
      if (request !== latest || isGone) {
        return;
      }

      logError('Failed to show the picked icon:', err);
      setError(
        isLauncherError(err)
          ? getTranslatedError(err, t)
          : t('common.loadFailed'),
      );
    }
  };

  return {
    path: () => icon()?.path,
    url: () => icon()?.url,
    error,
    pick: async () => {
      const path = await pickInstanceIcon(t('common.imageFilter') ?? '');

      if (path && !isGone) {
        await show(path);
      }
    },
    remove: () => {
      removedAt = latest;
      setIcon(undefined);
      setError(undefined);
      clearPreview();
    },
  };
};
