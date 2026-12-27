import type { DialogRootProps } from '@kobalte/core/dialog';

import { createMemo, For, omit, Show, type Component } from 'solid-js';

import { useRunningInstancesContext, type Instance } from '@/features/instance';
import { askConfirmation } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  LoadError,
  Skeleton,
} from '@/shared/ui-kit';

import {
  useChoosePackFiles,
  usePackFiles,
  useRemovePackFile,
} from '../api/packFiles';
import {
  copiesToTake,
  countLostVersions,
  type PackCopy,
  type PackCopySide,
  type PackFile,
} from '../model/packFiles';
import { PackFileRow } from './PackFileRow';

export type PackFilesDialogProps = DialogRootProps & {
  instanceId: Instance['id'];
};

/** The files the user and the pack have versions of: a choice is made at once, and can be changed. */
export const PackFilesDialog: Component<PackFilesDialogProps> = (props) => {
  const others = omit(props, 'instanceId');

  const [{ t }] = useTranslation();
  const [, { get: getRunning }] = useRunningInstancesContext();

  const files = usePackFiles(() => props.instanceId);
  const choose = useChoosePackFiles();
  const remove = useRemovePackFile();

  const isGameOn = createMemo(() => {
    const running = getRunning(props.instanceId);

    return Boolean(running?.isRunning || running?.isLoading);
  });

  // The controls are not disabled for the moment a change takes: they would lose the focus.
  const isBlocked = () => isGameOn() || choose.isPending || remove.isPending;

  const deleteFile = async ({ path, removal }: PackFile) => {
    if (isBlocked()) {
      return;
    }

    const id = props.instanceId;

    if (removal?.dropsCopy) {
      const allowed = await askConfirmation({
        header: t('instance.packFiles.loseTitle'),
        description: t('instance.packFiles.loseDescription', { count: 1 }),
        allow: t('common.delete'),
        deny: t('common.cancel'),
        destructive: true,
      });

      // A game may have started while the question was open.
      if (!allowed || isBlocked()) {
        return;
      }
    }

    void remove.mutate({ id, path });
  };

  const take = async (copies: PackCopy[]) => {
    if (isBlocked()) {
      return;
    }

    const id = props.instanceId;
    const lost = countLostVersions(files.data() ?? [], copies);

    if (lost > 0) {
      const allowed = await askConfirmation({
        header: t('instance.packFiles.loseTitle'),
        description: t('instance.packFiles.loseDescription', { count: lost }),
        allow: t('instance.packFiles.choose'),
        deny: t('common.cancel'),
        destructive: true,
      });

      // A game may have started while the question was open.
      if (!allowed || isBlocked()) {
        return;
      }
    }

    void choose.mutate({ id, copies });
  };

  const bulkButton = (side: PackCopySide) => {
    const copies = createMemo(() => copiesToTake(files.data() ?? [], side));
    const isNothingToTake = () => copies().length === 0;

    return (
      <Button
        variant='secondary'
        class='aria-disabled:cursor-not-allowed aria-disabled:opacity-50'
        disabled={isGameOn()}
        // Its own click leaves nothing to take: disabled, it would lose the focus.
        aria-disabled={isNothingToTake() ? 'true' : undefined}
        onClick={() => {
          if (!isNothingToTake()) {
            void take(copies());
          }
        }}
      >
        {t(`instance.packFiles.all.${side}`)}
      </Button>
    );
  };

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
          {bulkButton('mine')}
          {bulkButton('pack')}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
