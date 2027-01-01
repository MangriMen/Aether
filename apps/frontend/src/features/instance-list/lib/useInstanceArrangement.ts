import { createMemo, untrack } from 'solid-js';

import type {
  Instance,
  useBrokenInstances,
  useInstances,
} from '@/features/instance';
import type { useInstanceGroups } from '@/features/instance-groups';

import { useTranslation } from '@/shared/i18n';

import { createArrangementPreference } from '../model/instanceArrangementStore';
import {
  arrangeInstances,
  DEFAULT_ARRANGEMENT,
  takePlayStamp,
  type Arrangement,
  type PlayStamp,
} from '../model/instanceOrder';

/** The order, the groups and the view of the list of the page. */
export const useInstanceArrangement = (
  instances: ReturnType<typeof useInstances>,
  brokenInstances: ReturnType<typeof useBrokenInstances>,
  /** A few instances have no menu to change it in: the list is as it comes by default. */
  isFew: () => boolean,
  pinnedId: () => string | null | undefined,
  groups: ReturnType<typeof useInstanceGroups>,
  /** Not by the greeting, the skeletons or an error: the instances are read, and many. */
  hasManyRead: () => boolean,
  isSearching: () => boolean,
) => {
  const [{ locale }] = useTranslation();

  const [arrangement, setArrangement] = createArrangementPreference();

  // Once is enough: a retry of a failed read is not to take the list away.
  const areGroupsKnown = createMemo<boolean>(
    (was) => was === true || !groups.isLoading(),
  );

  const applied = createMemo((): Arrangement => {
    if (isFew()) {
      return DEFAULT_ARRANGEMENT;
    }

    const chosen = arrangement();
    // With no group, or none read, the list is without groups; the choice is kept.
    const hasNoGroups =
      chosen.grouping === 'custom' &&
      areGroupsKnown() &&
      !groups.data()?.length;

    return hasNoGroups ? { ...chosen, grouping: 'none' } : chosen;
  });

  /** The list is to be by groups that are not read yet: nothing is shown before them. */
  const isGrouping = () => applied().grouping === 'custom' && !areGroupsKnown();

  /** The stored choice is by the groups, and they cannot be read. */
  const isGroupingFailed = () =>
    hasManyRead() && arrangement().grouping === 'custom' && groups.isFailed();

  // Apart, so that a change of the view does not count the list anew.
  const order = createMemo(() => applied().order);
  const grouping = createMemo(() => applied().grouping);
  const view = createMemo(() => applied().view);

  // Play is remembered as it was first seen: a game writes it while the page is open, and
  // a card is not to move from under the pointer. A new choice takes it anew, that of the pin
  // included: after it is taken off, the block is for the one that is last by then.
  const stamps = createMemo(() => {
    order();
    grouping();
    pinnedId();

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

    if (isGrouping()) {
      return [];
    }

    return arrangeInstances({
      instances: instances.data() ?? [],
      broken: brokenInstances.data() ?? [],
      arrangement: { order: order(), grouping: grouping() },
      groups: groups.data(),
      showsEmptyGroups: hasManyRead() && !isSearching(),
      stampOf,
      locale: locale(),
    });
  });

  // Only what was chosen is written: the rest of what is applied may stand in for the stored.
  const changeArrangement = (change: Partial<Arrangement>) => {
    setArrangement((stored) => ({ ...stored, ...change }));
  };

  return {
    applied,
    changeArrangement,
    view,
    items,
    stampOf,
    isGrouping,
    isGroupingFailed,
  };
};
