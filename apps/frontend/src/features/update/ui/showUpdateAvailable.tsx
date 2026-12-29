import type { Owner } from 'solid-js';

import { SettingsTab, useSettingsSearchParams } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { Button, closeToast, showToast } from '@/shared/ui-kit';
import { createRootUnder } from '@/shared/utils';

import type { UpdateStatus } from '../model/update';

import { useUpdateConfirmation } from '../lib/useUpdateConfirmation';
import { RunningGamesHint } from './RunningGamesHint';
import { UpdateAndRestartWarningDialog } from './UpdateAndRestartWarningDialog';

/**
 * @param owner - What the toast lives under: see `createRootUnder`.
 * @returns Takes the toast down.
 */
export const showUpdateAvailable = (
  update: UpdateStatus,
  owner: Owner | null,
): (() => void) | undefined => {
  // The content lives in the root; the toast is shown outside it, since showing one writes the
  // toaster's store and Solid refuses writes inside an owned scope.
  const toast = createRootUnder(owner, (dispose) => {
    const { open } = useSettingsSearchParams();

    const close = () => {
      closeToast(number);
      dispose();
    };

    const goToUpdatePage = () => {
      open(SettingsTab.Update);
      close();
    };

    const [{ t }] = useTranslation();

    const confirmation = useUpdateConfirmation(() => update, close);
    // Spread by a name of its own: spread off `confirmation`, the whole object is wrapped in a memo
    // that the dialog then reads outside a tracking scope. The getters stay reactive either way.
    const { dialogProps } = confirmation;

    return {
      close,
      dispose,
      description: (
        <div class='gap-3 flex flex-col'>
          <span>
            {t('common.version')}
            &nbsp;
            <span class='font-medium'>v{update.version}</span>
            &nbsp;
            {t('settings.updateIsReadyToInstall')}
          </span>
          <div class='gap-4 flex'>
            <Button
              class='h-auto'
              size='sm'
              loading={confirmation.isUpdating()}
              disabled={confirmation.isBlocked()}
              onClick={confirmation.ask}
            >
              {t('settings.update')}
            </Button>
            <Button
              class='h-auto'
              size='sm'
              variant='outline'
              onClick={goToUpdatePage}
            >
              {t('settings.goToUpdatePage')}
            </Button>
          </div>
          <RunningGamesHint games={confirmation.blockingGames()} />
          <UpdateAndRestartWarningDialog {...dialogProps} />
        </div>
      ),
    };
  });

  if (!toast) {
    return;
  }

  // The handlers above close it by this: they run only once it is up.
  const number = showToast({
    description: toast.description,
    persistent: true,
    onDismiss: toast.dispose,
  });

  return toast.close;
};
