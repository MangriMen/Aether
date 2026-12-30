import {
  type Accessor,
  createMemo,
  createRoot,
  runWithOwner,
  createStore,
  type StoreReturn,
} from 'solid-js';

import { type ProgressEvent } from './progressEvent';
import {
  buildProgressIndex,
  getFinishedIds,
  type ProgressIndex,
} from './progressTree';

interface ProgressStore {
  payloads: Record<string, ProgressEvent>;
  /** How to run a failed install again, by what it installs where. */
  retries: Record<string, (() => void) | undefined>;
}

let progressStore: StoreReturn<ProgressStore> | undefined;
let progressIndex: Accessor<ProgressIndex> | undefined;

const getOrCreateProgressStore = () => {
  if (!progressStore) {
    // The store is a module singleton kept whole as a tuple, not read here.
    // eslint-disable-next-line solid/reactivity
    progressStore = createStore<ProgressStore>(
      {
        payloads: {},
        retries: {},
      },
      { name: 'progressStore' },
    );
  }

  return progressStore;
};

export const useProgressStore = () => {
  return getOrCreateProgressStore();
};

/**
 * The tree of the bars in the store. Rebuilt when a bar comes, goes or changes its parent or
 * mirror, not when one only moves on: those events reach the card of the bar alone.
 */
export const useProgressIndex = (): Accessor<ProgressIndex> => {
  if (!progressIndex) {
    const [store] = getOrCreateProgressStore();
    // Detached from the component that asks first: the memo is shared and outlives it.
    // `runWithOwner` gives undefined only when the callback throws, and then it rethrows.
    progressIndex = runWithOwner(null, () =>
      createRoot(() =>
        createMemo(() => buildProgressIndex(Object.values(store.payloads))),
      ),
    )!;
  }

  return progressIndex;
};

/** Removes a bar with its whole subtree: the run of it that comes instead has a new one. */
export const removeProgressTask = (id: string) => {
  const [, setStore] = getOrCreateProgressStore();
  const ids = [
    id,
    ...useProgressIndex()()
      .descendantsOf(id)
      .map((p) => p.progressBarId),
  ];

  setStore((store) => {
    for (const each of ids) {
      delete store.payloads[each];
    }
  });
};

/** Removes every finished root with its whole subtree. */
export const clearFinishedProgress = () => {
  const [, setStore] = getOrCreateProgressStore();
  const ids = getFinishedIds(useProgressIndex()());

  setStore((store) => {
    for (const id of ids) {
      delete store.payloads[id];
    }
  });
};
