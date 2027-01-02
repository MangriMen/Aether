import type { DialogRootProps } from '@kobalte/core/dialog';

import { For, omit, Show, type Component } from 'solid-js';

import type { Instance } from '@/features/instance';

import { ErrorDetails } from '@/features/errors';
import { useTranslation } from '@/shared/i18n';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogScrollArea,
  DialogTitle,
} from '@/shared/ui-kit';

import type { ManualDownload } from '../model/manualDownloads';

import { useOpenDownloadFolder } from '../api/manualDownloads';
import { useIsGameOn } from '../lib/useIsGameOn';
import { ManualDownloadRow } from './ManualDownloadRow';

export type ManualDownloadsDialogProps = DialogRootProps & {
  instanceId: Instance['id'];
  instanceName: string;
  files: ManualDownload[];
  /** What the plugin says of it in its own words. */
  details: string | undefined;
  onAnswer: (isContinued: boolean) => void;
};

/** The files of a pack only the user can download: where from, where to, and what comes after. */
export const ManualDownloadsDialog: Component<ManualDownloadsDialogProps> = (
  props,
) => {
  const others = omit(
    props,
    'instanceId',
    'instanceName',
    'files',
    'details',
    'onAnswer',
  );

  const [{ t }] = useTranslation();
  const isGameOn = useIsGameOn();
  const openFolder = useOpenDownloadFolder();

  return (
    <Dialog {...others}>
      <DialogContent class='max-w-2xl flex flex-col overflow-hidden'>
        <DialogHeader class='pr-8 shrink-0'>
          <DialogTitle>{t('instance.manualDownloads.title')}</DialogTitle>
          <DialogDescription class='wrap-anywhere'>
            {isGameOn(props.instanceId)
              ? t('instance.manualDownloads.gameRunning')
              : t('instance.manualDownloads.description', {
                  name: props.instanceName,
                })}
          </DialogDescription>
        </DialogHeader>
        <DialogScrollArea label={t('instance.manualDownloads.list')}>
          <ul class='flex flex-col'>
            <For each={props.files}>
              {(file) => (
                <ManualDownloadRow
                  file={file}
                  onOpenFolder={() =>
                    void openFolder.mutate({
                      instanceId: props.instanceId,
                      path: file.path,
                    })
                  }
                />
              )}
            </For>
          </ul>
        </DialogScrollArea>
        <Show when={props.details}>
          {(details) => <ErrorDetails details={details()} />}
        </Show>
        <DialogFooter class='shrink-0'>
          <Button
            disabled={isGameOn(props.instanceId)}
            onClick={() => props.onAnswer(true)}
          >
            {t('instance.packInterruptedContinue')}
          </Button>
          <Button variant='secondary' onClick={() => props.onAnswer(false)}>
            {t('common.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
