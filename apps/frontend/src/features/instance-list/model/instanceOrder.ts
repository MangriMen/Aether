import {
  getInstanceRecency,
  type BrokenInstance,
  type Instance,
  type InstanceView,
} from '@/features/instance';
import { MOD_LOADERS } from '@/features/minecraft';

import { compareVersions } from './instanceFilter';

export const ORDERS = ['recent', 'name', 'played', 'version'] as const;

export type Order = (typeof ORDERS)[number];

export const GROUPINGS = ['none', 'loader', 'version'] as const;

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
  kind: 'loader' | 'version' | 'broken';
  value: string;
  /** The instances under it. */
  memberIds: string[];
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

export const isBrokenItem = (
  item: Instance | BrokenInstance,
): item is BrokenInstance => 'reason' in item;

/** A damaged one may get readable under the same id: it is another card then. */
const toCard = (
  instance: Instance | BrokenInstance,
  groupKey?: string,
): GridCard => ({
  kind: 'card',
  key: `${isBrokenItem(instance) ? 'broken-card' : 'card'}:${instance.id}`,
  groupKey,
  instance,
});

/** What the list tells its rows apart by. */
export const getItemKey = (item: GridItem): string =>
  isGroupHeader(item) ? item.groupKey : item.key;

/** The keys of the cards in sight: those of the instances that are left. */
export const getShownKeys = (
  items: readonly GridItem[],
  shownIds: ReadonlySet<string>,
): ReadonlySet<string> =>
  new Set(
    items.flatMap((item) =>
      !isGroupHeader(item) && shownIds.has(item.instance.id) ? [item.key] : [],
    ),
  );

export type ArrangeInput = {
  instances: readonly Instance[];
  broken: readonly BrokenInstance[];
  arrangement: Pick<Arrangement, 'order' | 'grouping'>;
  stampOf: (instance: Instance) => PlayStamp;
  locale: string;
};

/** The list of the page: the instances in order, under their headers when grouped. */
export const arrangeInstances = ({
  instances,
  broken,
  arrangement: { order, grouping },
  stampOf,
  locale,
}: ArrangeInput): GridItem[] => {
  const byOrder: Record<Order, (a: Instance, b: Instance) => number> = {
    recent: (a, b) => stampOf(b).recency - stampOf(a).recency,
    name: () => 0,
    played: (a, b) => stampOf(b).timePlayed - stampOf(a).timePlayed,
    version: (a, b) => compareVersions(a.gameVersion, b.gameVersion),
  };

  const sorted = [...instances].sort(
    (a, b) =>
      byOrder[order](a, b) ||
      a.name.localeCompare(b.name, locale, { numeric: true }) ||
      a.id.localeCompare(b.id),
  );
  // Nothing but the id is known of a damaged one: they are last.
  const damaged = [...broken].sort((a, b) => a.id.localeCompare(b.id));

  if (grouping === 'none') {
    return [...sorted, ...damaged].map((instance) => toCard(instance));
  }

  const valueOf = (instance: Instance) =>
    grouping === 'loader' ? instance.loader : instance.gameVersion;

  const present = [...new Set(sorted.map(valueOf))];
  const values =
    grouping === 'loader'
      ? MOD_LOADERS.filter((loader) => present.includes(loader))
      : present.sort(compareVersions);

  const items: GridItem[] = [];

  const addGroup = (
    kind: GroupHeader['kind'],
    value: string,
    group: readonly (Instance | BrokenInstance)[],
  ) => {
    const groupKey = `${kind}:${value}`;

    items.push(
      { groupKey, kind, value, memberIds: group.map(({ id }) => id) },
      ...group.map((instance) => toCard(instance, groupKey)),
    );
  };

  for (const value of values) {
    addGroup(
      grouping,
      value,
      sorted.filter((instance) => valueOf(instance) === value),
    );
  }

  if (damaged.length > 0) {
    addGroup('broken', '', damaged);
  }

  return items;
};
