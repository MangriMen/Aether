import { createSignal, flush, onSettled } from 'solid-js';

import {
  getRemovalBlock,
  planRemoval,
  useRemovalQueueContext,
  useRunningInstancesContext,
  wasInstanceRemoved,
  type RemovalPlan,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { showToast } from '@/shared/ui-kit';

import type { InstanceSelection } from './useInstanceSelection';

import { findInSight, focusPlace } from '../model/focusPlace';
import { getPlacesAround, type SelectionPlace } from '../model/selection';
import { SELECT_PLACE_ATTRIBUTE } from '../model/selectionContext';

/**
 * The removal of the selected instances: the question, and where the focus goes while they are
 * removed and after. The removal itself goes on in the queue, over a change of the page too.
 */
export const useSelectionRemoval = (options: {
  page: () => Element | undefined;
  search: () => HTMLElement | undefined;
  selection: InstanceSelection;
  places: () => readonly SelectionPlace[];
  pinnedId: () => string | null | undefined;
  heroId: () => string | undefined;
}) => {
  const [{ t }] = useTranslation();
  const queue = useRemovalQueueContext();
  const [, { get }] = useRunningInstancesContext();

  // Kept after the answer: the dialog is still on screen while it closes.
  const [plan, setPlan] = createSignal<RemovalPlan>();
  const [isAsking, setIsAsking] = createSignal(false);

  let progressBar: HTMLDivElement | undefined;
  let isConfirmed = false;
  let neighbours: readonly SelectionPlace[] = [];

  const focusAfter = () => {
    const search = options.search();
    // With only a few instances left there is no search, and with none there is no card.
    const other =
      findInSight(options.page(), `[${SELECT_PLACE_ATTRIBUTE}]`) ??
      findInSight(options.page(), 'button:not([disabled])');
    const now = options.places();

    focusPlace(
      options.page(),
      neighbours
        .filter(({ instance }) => !wasInstanceRemoved(instance.id))
        // Where it was, or where it is now: a card gets another place out of its group.
        .flatMap(({ place, instance }) => [
          place,
          ...now
            .filter((other) => other.instance.id === instance.id)
            .map((other) => other.place),
        ]),
      search?.isConnected ? search : other,
    );
  };

  onSettled(() =>
    queue.onEnd(() => {
      // Only what had the focus in the bar: it is not to be taken from anything else.
      const wasInBar = !!progressBar?.contains(document.activeElement);

      return () => {
        if (wasInBar) {
          focusAfter();
        }
      };
    }),
  );

  const ask = () => {
    if (queue.progress() || !options.selection.isMode()) {
      return;
    }

    const asked = planRemoval(options.selection.visible(), {
      getBlock: (id) => getRemovalBlock(get(id)),
      pinnedId: options.pinnedId(),
      lastId: options.heroId(),
    });

    if (asked.remove.length === 0) {
      if (asked.keep.length > 0) {
        showToast({
          title: t('home.selection.nothingToRemove'),
          description: asked.keep
            .map(({ name, block }) => {
              const reason = t(`home.selection.blocks.${block}`);

              return `${name} (${reason})`;
            })
            .join(', '),
          variant: 'warning',
        });
      }

      return;
    }

    isConfirmed = false;
    setPlan(asked);
    setIsAsking(true);
  };

  const confirm = () => {
    // Not from a dialog that is closing: its buttons are still there.
    if (!isAsking()) {
      return;
    }

    const asked = plan();

    setIsAsking(false);
    flush();

    if (!asked || queue.progress()) {
      return;
    }

    isConfirmed = true;
    neighbours = getPlacesAround(
      options.places(),
      new Set(asked.remove.map(({ id }) => id)),
    );
    queue.start(asked.remove);
  };

  return {
    plan,
    isAsking,
    setIsAsking,
    ask,
    confirm,
    /** As the question goes: after "Delete" the focus is on "Stop", not where it was. */
    onCloseAutoFocus: (event: Event) => {
      if (!isConfirmed) {
        return;
      }

      isConfirmed = false;
      event.preventDefault();

      const stop = progressBar?.querySelector<HTMLElement>(
        '[data-removal-stop]',
      );

      // A short removal may be over by now.
      if (stop?.isConnected) {
        stop.focus();
      } else {
        focusAfter();
      }
    },
    progress: queue.progress,
    stop: queue.stop,
    setProgressBar: (element: HTMLDivElement) => (progressBar = element),
  };
};
