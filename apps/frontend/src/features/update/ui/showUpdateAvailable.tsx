import { createSignal, onFlush, type Owner } from 'solid-js';

import { SettingsTab, useSettingsSearchParams } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { Button, closeToast, showToast } from '@/shared/ui-kit';
import { createRootUnder } from '@/shared/utils';

import type { UpdateStatus } from '../model/update';

import { useRunningGames } from '../lib/useRunningGames';
import { useUpdate } from '../lib/useUpdate';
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

    const { isUpdating, updateAndRestart } = useUpdate();

    const runningGames = useRunningGames();

    const [isDialogOpen, setIsDialogOpen] = createSignal(false);

    const handleOpenDialog = () => {
      setIsDialogOpen(true);
    };

    // A failed install leaves the toast up, to try again from it; the error has been shown.
    const handleInstallUpdate = async () => {
      // `mutate` holds writes queued before it: without onFlush the dialog stays until the install ends.
      onFlush(() => setIsDialogOpen(false));

      if (await updateAndRestart(update, runningGames.keepsGames())) {
        closeToast(number);
        cleanup();
      }
    };

    const handleCancel = () => {
      setIsDialogOpen(false);
    };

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
              loading={isUpdating()}
              disabled={runningGames.isBlocked()}
              onClick={handleOpenDialog}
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
          <RunningGamesHint
            games={runningGames.isBlocked() ? runningGames.names() : []}
          />
          <UpdateAndRestartWarningDialog
            open={isDialogOpen()}
            keptGames={runningGames.keepsGames() ? runningGames.names() : []}
            onOpenChange={setIsDialogOpen}
            onOk={handleInstallUpdate}
            onCancel={handleCancel}
          />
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
