import type { Accessor } from 'solid-js';

import { showError } from '@/features/errors';
import { useCheckWideAllowedHost } from '@/features/plugins';
import { askConfirmation } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';
import { createIsDisposed } from '@/shared/utils';

export type UseSaveAllowedHostOptions = {
  /** What the entry was before the edit; an entry kept as it is gives nothing new. */
  saved: Accessor<string | undefined>;
  onSave: (host: string) => void;
  /** Called before the question: the focus comes back to where it is then. */
  focusInput: () => void;
};

/**
 * Saves an entry of the allowed sites. One that admits almost any site is saved only once the user
 * agrees to that; an entry the core could not check is not saved.
 */
export const useSaveAllowedHost = (options: UseSaveAllowedHostOptions) => {
  const [{ t }] = useTranslation();
  const checkIsWide = useCheckWideAllowedHost();
  const isClosed = createIsDisposed();

  // One at a time: Enter held down would ask again and again.
  let isSaving = false;

  const isAllowedByUser = async (host: string) => {
    if (host === options.saved()?.trim() || !(await checkIsWide(host))) {
      return true;
    }

    if (isClosed()) {
      return false;
    }

    options.focusInput();

    return askConfirmation({
      header: t('pluginSettings.wideHostConfirmTitle'),
      description: t('pluginSettings.wideHostConfirmDescription', { host }),
      allow: t('pluginSettings.accessConfirmAllow'),
      deny: t('pluginSettings.accessConfirmDeny'),
      grantsAccess: true,
    });
  };

  return async (host: string) => {
    if (isSaving) {
      return;
    }

    isSaving = true;

    try {
      // The editor may be gone by the answer, with its row removed.
      if ((await isAllowedByUser(host)) && !isClosed()) {
        options.onSave(host);
      }
    } catch (err) {
      showError({ title: t('pluginSettings.hostCheckFailed'), err, t });
    } finally {
      isSaving = false;
    }
  };
};
