import { createSignal } from 'solid-js';

import { showError } from '@/features/errors';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';

import { useEnableContents } from '../api/contentFileMutations';

/**
 * Enables files that may have gone since they were named: enabling those says nothing, so the
 * contents are read again.
 */
export const useCheckedEnable = () => {
  const [{ t }] = useTranslation();
  const enableContents = useEnableContents();
  const [isPending, setIsPending] = createSignal(false);

  /** Tells how many of the files are not there; `undefined` when that is not known, which is told. */
  const enable = async (
    instanceId: string,
    paths: string[],
  ): Promise<number | undefined> => {
    setIsPending(true);

    try {
      try {
        await enableContents.mutate({ id: instanceId, paths });
      } catch {
        // Told by the mutation itself.
        return undefined;
      }

      const content = await instanceCommands.listContent(instanceId);

      return paths.filter((path) => content[path]?.disabled !== false).length;
    } catch (err) {
      // The files were enabled: it is the reading that failed.
      showError({ title: t('content.failedToCheckEnabled'), err, t });

      return undefined;
    } finally {
      setIsPending(false);
    }
  };

  return { enable, isPending };
};
