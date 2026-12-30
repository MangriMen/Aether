import type { Component } from 'solid-js';

import { Show } from 'solid-js';

import type { SettingsEntryProps } from '@/shared/settings-layout';

import { showError } from '@/features/errors';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { SettingsEntry, SettingsGroup } from '@/shared/settings-layout';
import { Button } from '@/shared/ui-kit';

import { useAvailableUpdate } from '../lib/useAvailableUpdate';
import { useUpdateConfirmation } from '../lib/useUpdateConfirmation';
import { RunningGamesHint } from './RunningGamesHint';
import { UpdateAndRestartWarningDialog } from './UpdateAndRestartWarningDialog';
import { UpdateDescription } from './UpdateDescription';
import { WhatsNew } from './WhatsNew';

export type UpdateAppEntryProps = SettingsEntryProps;

export const UpdateAppEntry: Component<UpdateAppEntryProps> = (props) => {
  const [{ t }] = useTranslation();

  const {
    update,
    data: updateData,
    isFetching,
    isUpdateAvailable,
  } = useAvailableUpdate();

  const handleCheckUpdates = async () => {
    const result = await update.refetch();

    if (result.isError) {
      logError('Failed to check for updates:', result.error);
      showError({
        title: t('update.fetchError'),
        err: result.error,
        t,
        persistent: false,
      });
    }
  };

  const confirmation = useUpdateConfirmation(updateData);

  return (
    <div>
      <SettingsGroup>
        {/* One child: the hint belongs to the row, with no line between them. */}
        <div>
          <SettingsEntry
            title={t('settings.tab.update')}
            description={
              <UpdateDescription
                isUpdateAvailable={isUpdateAvailable()}
                isChecking={!update.isFetched}
                isFailed={update.isError}
                update={updateData()}
              />
            }
            {...props}
          >
            <UpdateButton
              isUpdateAvailable={isUpdateAvailable()}
              isFetching={isFetching()}
              isUpdating={confirmation.isUpdating()}
              isBlocked={confirmation.isBlocked()}
              onCheckUpdates={handleCheckUpdates}
              onSubmitUpdate={confirmation.ask}
            />
          </SettingsEntry>
          <Show when={isUpdateAvailable()}>
            <RunningGamesHint
              class='px-4 pb-3'
              games={confirmation.blockingGames()}
            />
          </Show>
        </div>
      </SettingsGroup>
      <UpdateAndRestartWarningDialog {...confirmation.dialogProps} />
      <Show when={updateData()?.body}>
        {(body) => <WhatsNew changelogBody={body()} />}
      </Show>
    </div>
  );
};

interface UpdateButtonProps {
  isUpdateAvailable: boolean;
  isFetching: boolean;
  isUpdating: boolean;
  /** A game runs: the launcher would restart under it. */
  isBlocked: boolean;
  onCheckUpdates: () => void;
  onSubmitUpdate: () => void;
}

const UpdateButton: Component<UpdateButtonProps> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <Show
      when={props.isUpdateAvailable}
      fallback={
        <Button loading={props.isFetching} onClick={props.onCheckUpdates}>
          {t('settings.checkForUpdates')}
        </Button>
      }
    >
      <Button
        loading={props.isUpdating}
        disabled={props.isBlocked}
        onClick={props.onSubmitUpdate}
      >
        {t('settings.installAndRestart')}
      </Button>
    </Show>
  );
};
