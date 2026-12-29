import { createMemo, untrack } from 'solid-js';

import type {
  Instance,
  useBrokenInstances,
  useInstances,
} from '@/features/instance';

import { useTranslation } from '@/shared/i18n';

import { createArrangementPreference } from '../model/instanceArrangementStore';
import {
  arrangeInstances,
  takePlayStamp,
  type PlayStamp,
} from '../model/instanceOrder';

/** The order, the groups and the view of the list of the page. */
export const useInstanceArrangement = (
  instances: ReturnType<typeof useInstances>,
  brokenInstances: ReturnType<typeof useBrokenInstances>,
  /** Whether there is enough to group; the order holds anyway, as it hides nothing. */
  hasEnoughToGroup: () => boolean,
) => {
  const [{ locale }] = useTranslation();

  const [arrangement, setArrangement] = createArrangementPreference();

  // Its own memo: what it is counted from changes far more often than the answer.
  const canGroup = createMemo(hasEnoughToGroup);

  // Apart, so that a change of the view does not count the list anew.
  const order = createMemo(() => arrangement().order);
  const grouping = createMemo(() => arrangement().grouping);
  const view = createMemo(() => arrangement().view);

  // Play is remembered as it was first seen: a game writes it while the page is open, and
  // a card is not to move from under the pointer. A new choice takes it anew.
  const stamps = createMemo(() => {
    order();
    grouping();

    return new Map<string, PlayStamp>();
  });

  const stampOf = (instance: Instance) => {
    const seen = stamps();
    // The id comes from the name, so a new instance may get the one of a removed one.
    const key = `${instance.id}/${instance.created}`;
    let stamp = seen.get(key);

    if (!stamp) {
      // Not to be followed: it is frozen.
      stamp = untrack(() => takePlayStamp(instance));
      seen.set(key, stamp);
    }

    return stamp;
  };

  const items = createMemo(() => {
    // Read here too: with one instance nothing is compared.
    stamps();

    return arrangeInstances({
      instances: instances.data() ?? [],
      broken: brokenInstances.data() ?? [],
      arrangement: {
        order: order(),
        grouping: canGroup() ? grouping() : 'none',
      },
      stampOf,
      locale: locale(),
    });
  });

  return { arrangement, setArrangement, view, items, stampOf };
};
