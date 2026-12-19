/* eslint-disable solid/reactivity -- the atoms are the signals themselves */
import type { TableReactivityBindings } from '@tanstack/table-core/reactivity';
import type { Owner } from 'solid-js';

import {
  batch,
  createMemo,
  createSignal,
  observable,
  runWithOwner,
  untrack,
} from 'solid-js';

interface AtomOptions {
  compare?: (a: unknown, b: unknown) => boolean;
  debugName?: string;
}

type Subscription = Parameters<TableReactivityBindings['addSubscription']>[0];

/**
 * Binds the table-core state atoms to Solid signals, so that reading a table
 * API inside JSX, a memo or an effect is tracked by Solid.
 */
export const createSolidReactivity = (
  owner: Owner | null,
): TableReactivityBindings => {
  const subscriptions = new Set<Subscription>();

  const subscribe = (read: () => unknown) => (observer: unknown) =>
    runWithOwner(owner, () =>
      observable(read as () => never).subscribe(observer as never),
    );

  return {
    createOptionsStore: true,
    wrapExternalAtoms: true,
    addSubscription: (subscription) => {
      subscriptions.add(subscription);
    },
    unmount: () => {
      subscriptions.forEach((subscription) => subscription.unsubscribe());
      subscriptions.clear();
    },
    schedule: (fn) => queueMicrotask(fn),
    createReadonlyAtom: ((fn: () => unknown, options?: AtomOptions) => {
      const memo = createMemo(() => fn(), undefined, {
        equals: options?.compare,
        name: options?.debugName,
      });
      return Object.assign(memo, {
        get: () => memo(),
        subscribe: subscribe(memo),
      });
    }) as unknown as TableReactivityBindings['createReadonlyAtom'],
    createWritableAtom: ((value: unknown, options?: AtomOptions) => {
      const [read, write] = createSignal(value, {
        equals: options?.compare,
        name: options?.debugName,
      });
      return Object.assign(read, {
        set: (updater: unknown) => {
          (write as (value: unknown) => void)(updater);
        },
        get: () => read(),
        subscribe: subscribe(read),
      });
    }) as unknown as TableReactivityBindings['createWritableAtom'],
    untrack,
    batch,
  };
};
