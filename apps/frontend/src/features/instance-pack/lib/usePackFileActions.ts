import { createMemo, type Accessor } from 'solid-js';

import { useRunningInstancesContext, type Instance } from '@/features/instance';
import { askConfirmation } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';

import { useChoosePackFiles, useRemovePackFile } from '../api/packFiles';
import {
  countLostVersions,
  type PackCopy,
  type PackFile,
} from '../model/packFiles';

/** Choosing between the versions of pack files and deleting them: a loss is asked about. */
export const usePackFileActions = (
  instanceId: Accessor<Instance['id']>,
  files: Accessor<PackFile[]>,
) => {
  const [{ t }] = useTranslation();
  const [, { get: getRunning }] = useRunningInstancesContext();

  const choose = useChoosePackFiles();
  const remove = useRemovePackFile();

  const isGameOn = createMemo(() => {
    const running = getRunning(instanceId());

    return Boolean(running?.isRunning || running?.isLoading);
  });

  // The controls are not disabled for the moment a change takes: they would lose the focus.
  const isBlocked = () => isGameOn() || choose.isPending || remove.isPending;

  /** Whether the user agrees to lose `count` kept versions, and the files can still be changed. */
  const confirmLoss = async (count: number, allow: string | undefined) => {
    const allowed = await askConfirmation({
      header: t('instance.packFiles.loseTitle'),
      description: t('instance.packFiles.loseDescription', { count }),
      allow,
      deny: t('common.cancel'),
      destructive: true,
    });

    // A game may have started while the question was open.
    return allowed && !isBlocked();
  };

  const deleteFile = async ({ path, removal }: PackFile) => {
    if (isBlocked()) {
      return;
    }

    const id = instanceId();

    if (removal?.dropsCopy && !(await confirmLoss(1, t('common.delete')))) {
      return;
    }

    void remove.mutate({ id, path });
  };

  const take = async (copies: PackCopy[]) => {
    if (isBlocked()) {
      return;
    }

    const id = instanceId();
    const lost = countLostVersions(files(), copies);

    if (
      lost > 0 &&
      !(await confirmLoss(lost, t('instance.packFiles.choose')))
    ) {
      return;
    }

    void choose.mutate({ id, copies });
  };

  return { isGameOn, deleteFile, take };
};
