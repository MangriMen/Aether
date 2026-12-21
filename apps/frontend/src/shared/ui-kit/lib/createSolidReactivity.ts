import type {
  TableAtomOptions,
  TableReactivityBindings,
} from '@tanstack/table-core/reactivity';
import type { Accessor, Owner } from 'solid-js';

import {
  createEffect,
  createMemo,
  createRoot,
  createSignal,
  runWithOwner,
  untrack,
} from 'solid-js';

// Port of the Solid 2 adapter in TanStack/table#6648 (ryansolid/table@solid-table-solid-2).

type Subscription = Parameters<TableReactivityBindings['addSubscription']>[0];
type Observer<T> = { next?: (value: T) => void } | ((value: T) => void);

/**
 * Subscribes an observer to a Solid accessor. The observer hears each change
 * once it commits, not the value the accessor had when subscribing.
 */
const subscribeToSignal = <T>(
  signal: Accessor<T>,
  owner: Owner,
  observer: Observer<T>,
): Subscription => {
  const next = (value: T) =>
    typeof observer === 'function' ? observer(value) : observer.next?.(value);
  let dispose!: () => void;
  runWithOwner(owner, () =>
    createRoot((d) => {
      dispose = d;
      // Like a TanStack Store subscription, report changes only: the first
      // run is the value at subscribe time (a pending one waits for it).
      let started = false;
      let last: T;
      createEffect(signal, (value) => {
        if (started && value === last) {
          return;
        }

        last = value;

        if (started) {
          next(value);
        }

        started = true;
      });
    }),
  );
  return { unsubscribe: () => dispose() };
};

const signalToReadonlyAtom = <T>(signal: Accessor<T>, owner: Owner) =>
  Object.assign(signal, {
    get: () => signal(),
    subscribe: (observer: Observer<T>) =>
      subscribeToSignal(signal, owner, observer),
  });

/**
 * Binds the table-core state atoms to Solid signals and derived atoms to memos,
 * so that reading a table API inside JSX, a memo or an effect is tracked by Solid.
 *
 * Solid 2 applies writes when it flushes, so a read straight after a write in
 * the same tick sees the committed value. Table-core writes through updater
 * functions, which do see the pending value, so its own updates compose.
 */
export const createSolidReactivity = (
  owner: Owner,
): TableReactivityBindings => {
  const subscriptions = new Set<Subscription>();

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
    schedule: (fn) => queueMicrotask(() => fn()),
    createReadonlyAtom: (<T>(fn: () => T, options?: TableAtomOptions<T>) => {
      const memo = createMemo(() => fn(), {
        equals: options?.compare,
        name: options?.debugName,
      });
      // eslint-disable-next-line solid/reactivity -- table-core reads its atoms inside tracked scopes
      return signalToReadonlyAtom(memo, owner);
    }) as TableReactivityBindings['createReadonlyAtom'],
    createWritableAtom: (<T>(value: T, options?: TableAtomOptions<T>) => {
      // Solid reads a function passed to `createSignal` as a compute
      // function, so a function value is wrapped to stay a plain value.
      const [signal, setSignal] = createSignal<T>(
        (typeof value === 'function' ? () => value : value) as never,
        {
          equals: options?.compare,
          name: options?.debugName,
          // Table-core writes state from inside computations: syncing
          // controlled state and options, and syncing external atoms.
          ownedWrite: true,
        },
      );
      // eslint-disable-next-line solid/reactivity -- table-core reads its atoms inside tracked scopes
      return Object.assign(signalToReadonlyAtom(signal, owner), {
        set: (updater: T | ((prevVal: T) => T)) => {
          setSignal(
            (typeof updater === 'function' ? updater : () => updater) as never,
          );
        },
      });
    }) as TableReactivityBindings['createWritableAtom'],
    untrack,
    // Solid 2 batches every write until the next flush.
    batch: (fn) => fn(),
  };
};
