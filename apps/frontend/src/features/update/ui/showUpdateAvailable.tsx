import type { Owner } from 'solid-js';

import { SettingsTab, useSettingsSearchParams } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { Button, closeToast, showToast } from '@/shared/ui-kit';
import { createRootUnder } from '@/shared/utils';

import type { UpdateStatus } from '../model/update';

import { useUpdateConfirmation } from '../lib/useUpdateConfirmation';
import { RunningGamesHint } from './RunningGamesHint';
import { UpdateAndRestartWarningDialog } from './UpdateAndRestartWarningDialog';

let isAlreadyOpened = false;

/** @param owner - What the toast lives under: see `createRootUnder`. */
export const showUpdateAvailable = (
  update: UpdateStatus,
  owner: Owner | null,
) => {
  if (isAlreadyOpened) {
    return;
  }

  isAlreadyOpened = true;

  let number!: number;

  // The content lives in the root; the toast is shown outside it, since showing one writes the
  // toaster's store and Solid refuses writes inside an owned scope.
  const toast = createRootUnder(owner, (dispose) => {
    const { open } = useSettingsSearchParams();

    // The toast is gone: another one may come up for the next update.
    const cleanup = () => {
      isAlreadyOpened = false;
      dispose();
    };

    const goToUpdatePage = () => {
      closeToast(number);
      open(SettingsTab.Update);
      cleanup();
    };

    const [{ t }] = useTranslation();

    const confirmation = useUpdateConfirmation(
      () => update,
      () => {
        closeToast(number);
        cleanup();
      },
    );

    return {
      cleanup,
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
          <UpdateAndRestartWarningDialog {...confirmation.dialogProps} />
        </div>
      ),
    };
  });

  if (toast) {
    number = showToast({
      description: toast.description,
      persistent: true,
      onDismiss: toast.cleanup,
    });
  }
};
