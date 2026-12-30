import type { DialogRootProps } from '@kobalte/core/dialog';

import { For, omit, Show, type Component } from 'solid-js';

import type { Instance } from '@/features/instance';

import { useTranslation } from '@/shared/i18n';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  LoadError,
  Skeleton,
} from '@/shared/ui-kit';

import { usePackFiles } from '../api/packFiles';
import { usePackFileActions } from '../lib/usePackFileActions';
import { PackFileRow } from './PackFileRow';
import { PackFilesBulkButton } from './PackFilesBulkButton';

export type PackFilesDialogProps = DialogRootProps & {
  instanceId: Instance['id'];
};

/** The files the user and the pack have versions of: a choice is made at once, and can be changed. */
export const PackFilesDialog: Component<PackFilesDialogProps> = (props) => {
  const others = omit(props, 'instanceId');

  const [{ t }] = useTranslation();

  const files = usePackFiles(() => props.instanceId);
  const listed = () => files.data() ?? [];
  const { isGameOn, deleteFile, take } = usePackFileActions(
    () => props.instanceId,
    listed,
  );

  return (
    <Dialog {...others}>
      <DialogContent class='max-w-2xl'>
        <DialogHeader>
          <DialogTitle>{t('instance.packFiles.title')}</DialogTitle>
          <DialogDescription>
            {isGameOn()
              ? t('instance.packFiles.gameRunning')
              : t('instance.packFiles.description')}
          </DialogDescription>
        </DialogHeader>
        <Show
          when={files.data()}
          fallback={
            <Show
              when={files.isFailed()}
              fallback={<Skeleton class='rounded-md' height={32} />}
            >
              <LoadError
                variant='inline'
                message={t('instance.packFiles.loadError')}
                onRetry={files.refetch}
              />
            </Show>
          }
        >
          {(list) => (
            <ul class='max-h-96 overflow-y-auto'>
              <For
                each={list()}
                keyed={(file) => file.path}
                fallback={
                  <li class='text-sm text-muted-foreground'>
                    {t('instance.packFiles.empty')}
                  </li>
                }
              >
                {(file) => (
                  <PackFileRow
                    file={file()}
                    disabled={isGameOn()}
                    onChoose={(copy) => void take([copy])}
                    onRemove={() => void deleteFile(file())}
                  />
                )}
              </For>
            </ul>
          )}
        </Show>
        <DialogFooter>
          <For each={['mine', 'pack'] as const}>
            {(side) => (
              <PackFilesBulkButton
                side={side}
                files={listed()}
                disabled={isGameOn()}
                onTake={(copies) => void take(copies)}
              />
            )}
          </For>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
