import type { InstanceGroup } from '@/features/instance-groups';

import {
  compareById,
  compareByName,
  getInstanceRecency,
  isBrokenItem,
  type BrokenInstance,
  type Instance,
  type InstanceView,
} from '@/features/instance';
import { MOD_LOADERS } from '@/features/minecraft';

import { compareVersions } from './instanceFilter';

export const ORDERS = ['recent', 'name', 'played', 'version'] as const;

export type Order = (typeof ORDERS)[number];

/** `custom` is the groups of the user. */
export const GROUPINGS = ['none', 'custom', 'loader', 'version'] as const;

export type Grouping = (typeof GROUPINGS)[number];

export type Arrangement = {
  order: Order;
  grouping: Grouping;
  view: InstanceView;
};

export const DEFAULT_ARRANGEMENT: Arrangement = {
  order: 'recent',
  grouping: 'none',
  view: 'grid',
};

/** What of the play of an instance the order looks at. */
export type PlayStamp = { recency: number; timePlayed: number };

export type StampOf = (instance: Instance) => PlayStamp;

export const takePlayStamp = (instance: Instance): PlayStamp => ({
  recency: getInstanceRecency(instance),
  timePlayed: instance.timePlayed,
});

export type GroupHeader = {
  groupKey: string;
  kind: 'custom' | 'others' | 'loader' | 'version' | 'broken';
  value: string;
  /** The instances under it. */
  memberIds: string[];
  /** The group of the user it heads. */
  group?: InstanceGroup;
  /** What `moveGroup` takes to swap it with the group above; none for the first one. */
  upBeforeId?: string;
  /** The same for the group below: `null` is the end, `undefined` is for the last one. */
  downBeforeId?: string | null;
};

/** A place of an instance in the list: one instance may come to have several. */
export type GridCard = {
  kind: 'card';
  key: string;
  /** The group it stands in; none in a list without groups. */
  groupKey?: string;
  instance: Instance | BrokenInstance;
};

export type GridItem = GroupHeader | GridCard;

export const isGroupHeader = (item: GridItem): item is GroupHeader =>
  item.kind !== 'card';

/** A damaged one may get readable under the same id: it is another card then. */
const toCard = (
  instance: Instance | BrokenInstance,
  groupKey?: string,
  /** Tells apart the places of an instance that has several. */
  place?: string,
): GridCard => {
  const key = `${isBrokenItem(instance) ? 'broken-card' : 'card'}:${instance.id}`;

  return {
    kind: 'card',
    key: place ? `${key}@${place}` : key,
    groupKey,
    instance,
  };
};

/** A header with the cards under it. */
const toSection = (
  header: Omit<GroupHeader, 'memberIds'>,
  members: readonly (Instance | BrokenInstance)[],
  place?: string,
): GridItem[] => [
  { ...header, memberIds: members.map(({ id }) => id) },
  ...members.map((instance) => toCard(instance, header.groupKey, place)),
];

/** The section of the damaged ones that stand apart; none with none of them. */
const toBrokenSection = (broken: readonly BrokenInstance[]): GridItem[] =>
  broken.length > 0
    ? toSection({ groupKey: 'broken:', kind: 'broken', value: '' }, broken)
    : [];

/** What the list tells its rows apart by. */
export const getItemKey = (item: GridItem): string =>
  isGroupHeader(item) ? item.groupKey : item.key;

/** The keys of the cards in sight: of the instances that are left, out of a collapsed group. */
export const getShownKeys = (
  items: readonly GridItem[],
  shownIds: ReadonlySet<string>,
  collapsedKeys: ReadonlySet<string>,
): ReadonlySet<string> =>
  new Set(
    items.flatMap((item) =>
      !isGroupHeader(item) &&
      shownIds.has(item.instance.id) &&
      !collapsedKeys.has(item.groupKey ?? '')
        ? [item.key]
        : [],
    ),
  );

/** The headers of the groups that the instances stand in. */
export const getGroupKeysOf = (
  items: readonly GridItem[],
  instanceIds: readonly string[],
): ReadonlySet<string> =>
  new Set(
    items.flatMap((item) =>
      !isGroupHeader(item) &&
      item.groupKey &&
      instanceIds.includes(item.instance.id)
        ? [item.groupKey]
        : [],
    ),
  );

export type ArrangeInput = {
  instances: readonly Instance[];
  broken: readonly BrokenInstance[];
  arrangement: Pick<Arrangement, 'order' | 'grouping'>;
  groups?: readonly InstanceGroup[];
  /** A group with no members has its header: not while searching or before the instances. */
  showsEmptyGroups?: boolean;
  stampOf: (instance: Instance) => PlayStamp;
  locale: string;
};

/**
 * The groups of the user, then the ones in none of them. A damaged one stands last in its
 * groups, or apart with none.
 */
const arrangeByGroups = (
  sorted: readonly Instance[],
  damaged: readonly BrokenInstance[],
  groups: readonly InstanceGroup[],
  showsEmptyGroups: boolean,
): GridItem[] => {
  const all = [...sorted, ...damaged];
  const grouped = new Set(groups.flatMap((group) => group.instanceIds));

  const items = groups.flatMap((group, index) => {
    // By what the core says: members that have not been read do not make it empty.
    if (group.instanceIds.length === 0 && !showsEmptyGroups) {
      return [];
    }

    const members = new Set(group.instanceIds);

    return toSection(
      {
        groupKey: `custom:${group.id}`,
        kind: 'custom',
        value: group.name,
        group,
        upBeforeId: groups[index - 1]?.id,
        downBeforeId:
          index < groups.length - 1
            ? (groups[index + 2]?.id ?? null)
            : undefined,
      },
      all.filter(({ id }) => members.has(id)),
      // A card of its own in each group: a change of one does not build it anew in another.
      group.id,
    );
  });

  const others = sorted.filter(({ id }) => !grouped.has(id));

  if (others.length > 0) {
    items.push(
      ...toSection({ groupKey: 'others:', kind: 'others', value: '' }, others),
    );
  }

  items.push(...toBrokenSection(damaged.filter(({ id }) => !grouped.has(id))));

  return items;
};

/** The list of the page: the instances in order, under their headers when grouped. */
export const arrangeInstances = ({
  instances,
  broken,
  arrangement: { order, grouping },
  groups = [],
  showsEmptyGroups = false,
  stampOf,
  locale,
}: ArrangeInput): GridItem[] => {
  const byOrder: Record<Order, (a: Instance, b: Instance) => number> = {
    recent: (a, b) => stampOf(b).recency - stampOf(a).recency,
    name: () => 0,
    played: (a, b) => stampOf(b).timePlayed - stampOf(a).timePlayed,
    version: (a, b) => compareVersions(a.gameVersion, b.gameVersion),
  };

  const byName = compareByName(locale);
  const sorted = [...instances].sort(
    (a, b) => byOrder[order](a, b) || byName(a, b),
  );
  // Nothing but the id is known of a damaged one: they are last.
  const damaged = [...broken].sort(compareById);

  if (grouping === 'none') {
    return [...sorted, ...damaged].map((instance) => toCard(instance));
  }

  if (grouping === 'custom') {
    return arrangeByGroups(sorted, damaged, groups, showsEmptyGroups);
  }

  const valueOf = (instance: Instance) =>
    grouping === 'loader' ? instance.loader : instance.gameVersion;

  const present = [...new Set(sorted.map(valueOf))];
  const values =
    grouping === 'loader'
      ? MOD_LOADERS.filter((loader) => present.includes(loader))
      : present.sort(compareVersions);

  const items = values.flatMap((value) =>
    toSection(
      { groupKey: `${grouping}:${value}`, kind: grouping, value },
      sorted.filter((instance) => valueOf(instance) === value),
    ),
  );

  items.push(...toBrokenSection(damaged));

  return items;
};
