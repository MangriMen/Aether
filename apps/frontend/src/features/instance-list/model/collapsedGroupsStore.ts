import { makePersisted } from '@solid-primitives/storage';
import { createSignal } from 'solid-js';

export const COLLAPSED_STORAGE_KEY = 'aether:instance-list-collapsed';

/** What is stored may be edited by hand: what is not a list of keys is dropped. */
export const parseCollapsed = (stored: string): string[] => {
  let data: unknown;

  try {
    data = JSON.parse(stored);
  } catch {
    return [];
  }

  return Array.isArray(data)
    ? data.filter((key): key is string => typeof key === 'string')
    : [];
};

/**
 * The keys of the collapsed groups, kept between the runs of the launcher. Those of removed groups
 * stay: an id of a group is not used again.
 */
export const createCollapsedPreference = () =>
  makePersisted(createSignal<string[]>([]), {
    name: COLLAPSED_STORAGE_KEY,
    deserialize: parseCollapsed,
  });
