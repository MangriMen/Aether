import type { ModLoader } from '@/features/minecraft';

import {
  getInstanceState,
  type BrokenInstance,
  type Instance,
} from '@/features/instance';
import { MOD_LOADER_NAMES } from '@/features/minecraft';

export const STATE_FILTERS = [
  'ready',
  'running',
  'installing',
  'notInstalled',
  'broken',
] as const;

export type StateFilter = (typeof STATE_FILTERS)[number];

export const PLAYED_FILTERS = ['week', 'month', 'old', 'never'] as const;

export type PlayedFilter = (typeof PLAYED_FILTERS)[number];

export type InstanceFilters = {
  loader: ModLoader | null;
  versions: string[];
  states: StateFilter[];
  played: PlayedFilter | null;
};

/** A list's "any" value. Not an empty string: the list takes one for nothing chosen. */
export const ANY = 'any';

export const NO_FILTERS: InstanceFilters = {
  loader: null,
  versions: [],
  states: [],
  played: null,
};

/** What the search and the filters see of an instance; a damaged one has little of it. */
export type FilterTarget = {
  id: string;
  /** What the search looks in. */
  text: string;
  loader?: ModLoader;
  version?: string;
  state: StateFilter;
  lastPlayed?: string | null;
};

const DAY = 24 * 60 * 60 * 1000;

const PLAYED_CHECKS: Record<PlayedFilter, (days: number | null) => boolean> = {
  week: (days) => days !== null && days <= 7,
  month: (days) => days !== null && days <= 30,
  old: (days) => days !== null && days > 182,
  never: (days) => days === null,
};

const normalize = (text: string) =>
  text.trim().toLowerCase().replaceAll('ё', 'е');

export const instanceTarget = (
  instance: Instance,
  running: { isRunning: boolean; isLaunching?: boolean } | undefined,
): FilterTarget => {
  const state = getInstanceState(instance.installStage, running);

  return {
    id: instance.id,
    text: `${instance.name} ${MOD_LOADER_NAMES[instance.loader]} ${instance.gameVersion}`,
    loader: instance.loader,
    version: instance.gameVersion,
    state: state === 'launching' ? 'running' : (state ?? 'ready'),
    lastPlayed: instance.lastPlayed,
  };
};

export const brokenTarget = (instance: BrokenInstance): FilterTarget => ({
  id: instance.id,
  text: instance.id,
  state: 'broken',
});

export type FilterGroup = keyof InstanceFilters;

const wasPlayed = (
  target: FilterTarget,
  played: PlayedFilter,
  now: number,
): boolean => {
  // A damaged instance has nothing known of its play, "never" included.
  if (target.state === 'broken') {
    return false;
  }

  const days = target.lastPlayed
    ? (now - Date.parse(target.lastPlayed)) / DAY
    : null;

  return PLAYED_CHECKS[played](days);
};

/** Whether the target passes the search and every group; `skip` leaves one group out. */
export const matchesFilters = (
  target: FilterTarget,
  filters: InstanceFilters,
  query: string,
  now: number,
  skip?: FilterGroup,
): boolean => {
  if (!normalize(target.text).includes(normalize(query))) {
    return false;
  }

  if (skip !== 'loader' && filters.loader !== null) {
    if (target.loader !== filters.loader) {
      return false;
    }
  }

  if (skip !== 'versions' && filters.versions.length > 0) {
    if (!target.version || !filters.versions.includes(target.version)) {
      return false;
    }
  }

  if (skip !== 'states' && filters.states.length > 0) {
    if (!filters.states.includes(target.state)) {
      return false;
    }
  }

  return (
    skip === 'played' ||
    filters.played === null ||
    wasPlayed(target, filters.played, now)
  );
};

const GROUP_VALUE = {
  loader: (target: FilterTarget) => target.loader,
  versions: (target: FilterTarget) => target.version,
  states: (target: FilterTarget) => target.state,
};

/** How many would be left for each value of a group, and for none chosen in it. */
export const countByGroup = (
  targets: readonly FilterTarget[],
  filters: InstanceFilters,
  query: string,
  now: number,
  group: FilterGroup,
): { any: number; byValue: Record<string, number> } => {
  const left = targets.filter((target) =>
    matchesFilters(target, filters, query, now, group),
  );
  const byValue: Record<string, number> = {};

  const add = (value: string) => {
    byValue[value] = (byValue[value] ?? 0) + 1;
  };

  // A target has one value in a group, but may be within several periods of play.
  const valuesOf = (target: FilterTarget) =>
    group === 'played'
      ? PLAYED_FILTERS.filter((played) => wasPlayed(target, played, now))
      : [GROUP_VALUE[group](target)];

  for (const value of left.flatMap(valuesOf)) {
    if (value) {
      add(value);
    }
  }

  return { any: left.length, byValue };
};

const RELEASE = /^(\d+(?:\.\d+)+)(?:-(?:pre|rc)-?\d+)?$/;

const byNumbers = (a: string, b: string) =>
  a.localeCompare(b, 'en', { numeric: true });

/** Releases first, the newer above, each over its pre-releases; the rest below. */
export const compareVersions = (a: string, b: string): number => {
  const base = (version: string) => RELEASE.exec(version)?.[1];
  const [baseA, baseB] = [base(a), base(b)];

  if (baseA === undefined || baseB === undefined) {
    if (baseA === baseB) {
      return byNumbers(b, a);
    }

    return baseA === undefined ? 1 : -1;
  }

  if (baseA !== baseB) {
    return byNumbers(baseB, baseA);
  }

  if (a === baseA || b === baseB) {
    return a === baseA ? -1 : 1;
  }

  return byNumbers(b, a);
};

/** The versions to choose from: those the instances have, and the chosen ones that are gone. */
export const listVersions = (
  targets: readonly FilterTarget[],
  chosen: readonly string[],
): string[] =>
  [
    ...new Set([
      ...targets.flatMap(({ version }) => (version ? [version] : [])),
      ...chosen,
    ]),
  ].sort(compareVersions);

export const hasFilters = (filters: InstanceFilters): boolean =>
  filters.loader !== null ||
  filters.played !== null ||
  filters.versions.length > 0 ||
  filters.states.length > 0;
