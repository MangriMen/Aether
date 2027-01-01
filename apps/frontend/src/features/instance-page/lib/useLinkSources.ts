import {
  createEffect,
  createMemo,
  createSignal,
  type Accessor,
} from 'solid-js';

import type { ProviderId } from '@/features/content';

import { useLinkContentSources } from '@/features/content';
import { isCancelledError } from '@/features/errors';
import {
  cancelProgress,
  useSourceSearch,
  type SourceSearch,
} from '@/features/progress';

export type LinkSourcesView = 'choice' | 'search' | 'result';

/**
 * One search for the source of files and where it is. The dialog of a search closes only when the
 * search has ended, so that the next one of the instance does not meet it.
 */
export const useLinkSources = (options: {
  instanceId: Accessor<string>;
  contentPaths: Accessor<string[]>;
  onClose: () => void;
}) => {
  const link = useLinkContentSources();
  const ongoing = useSourceSearch(options.instanceId);

  // Asked for before the bar is there, it waits for the bar.
  const [isCancelWanted, setIsCancelWanted] = createSignal(false);

  // The dialog goes away after a cancel, and shows what it did until it has.
  const isCancelled = () => isCancelledError(link.error);
  const isSearching = () => link.isPending || isCancelled();

  const view = createMemo((): LinkSourcesView => {
    if (isSearching()) {
      return 'search';
    }

    return link.data ? 'result' : 'choice';
  });

  // The bar ends a moment before the command answers.
  const progress = createMemo<SourceSearch | undefined>((last) =>
    isSearching() ? (ongoing() ?? last) : undefined,
  );

  const canCancel = () => progress()?.cancel !== 'closed';
  const isCancelling = () =>
    isCancelled() ||
    progress()?.cancel === 'requested' ||
    (isCancelWanted() && canCancel());

  createEffect(
    () => {
      const search = ongoing();

      return isCancelWanted() && search?.cancel === 'open'
        ? search.barId
        : undefined;
    },
    (barId) => {
      if (barId !== undefined) {
        void cancelProgress(barId);
      }
    },
  );

  const start = async (providerId: ProviderId) => {
    try {
      await link.mutate({
        id: options.instanceId(),
        providerId,
        paths: options.contentPaths(),
      });
    } catch (error) {
      // Any other failure is shown by the dialog.
      if (isCancelledError(error)) {
        options.onClose();
      }
    } finally {
      setIsCancelWanted(false);
    }
  };

  /** Closes the dialog, or calls the search off, which closes it once the search has ended. */
  const close = () => {
    if (!isSearching()) {
      options.onClose();
    } else if (canCancel()) {
      setIsCancelWanted(true);
    }
  };

  return {
    view,
    progress,
    isCancelling,
    isCancelBlocked: () => isCancelling() || !canCancel(),
    result: () => link.data,
    error: () => (isSearching() ? null : link.error),
    start,
    close,
  };
};
