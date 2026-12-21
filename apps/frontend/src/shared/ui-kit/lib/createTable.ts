import type {
  RowData,
  Table,
  TableFeatures,
  TableOptions,
} from '@tanstack/table-core';

import { constructTable } from '@tanstack/table-core';
import {
  table_setOptions,
  table_syncExternalStateToBaseAtoms,
} from '@tanstack/table-core/static-functions';
import {
  $PROXY,
  createMemo,
  createRenderEffect,
  createRoot,
  getOwner,
  merge,
  onCleanup,
  runWithOwner,
} from 'solid-js';

import { createSolidReactivity } from './createSolidReactivity';

// Port of the Solid 2 adapter in TanStack/table#6648 (ryansolid/table@solid-table-solid-2),
// without the `Subscribe` and `FlexRender` members (FlexRender lives in `composite/`).

/**
 * Creates a table whose state is backed by Solid signals. Options may be
 * reactive: getters on `tableOptions` are read again when their signals change.
 * Read table APIs inside JSX, `createMemo` or `createEffect` to track updates.
 */
export const createTable = <
  TFeatures extends TableFeatures,
  TData extends RowData,
>(
  tableOptions: TableOptions<TFeatures, TData>,
): Table<TFeatures, TData> => {
  // The scope the table's atoms and memos are built in, made now under the
  // component: built from the memo below, they would otherwise run under an
  // ancestor of the memo, which Solid warns about. It is disposed with the component.
  const owner = createRoot(() => getOwner()!);
  const reactivity = createSolidReactivity(owner);

  // A Solid store keeps its identity when it changes in place, like the data
  // of a Solid Query query, but table-core memoizes row models by reference.
  // So a store array is passed on as a fresh copy each time its items change.
  const data = createMemo(() => {
    const value = tableOptions.data as unknown as
      | (TData[] & { [$PROXY]?: unknown })
      | undefined;
    return value?.[$PROXY] ? [...value] : value;
  });

  const mergedOptions = merge(tableOptions, {
    get data() {
      return data();
    },
    features: {
      coreReactivityFeature: reactivity,
      ...tableOptions.features,
    },
  }) as unknown as TableOptions<TFeatures, TData>;

  const resolvedOptions = merge(
    {
      mergeOptions: (
        defaultOptions: TableOptions<TFeatures, TData>,
        options: TableOptions<TFeatures, TData>,
      ) => merge(defaultOptions, options),
    },
    mergedOptions,
  ) as unknown as TableOptions<TFeatures, TData>;

  // Built in a memo, so construction waits under `Loading` while an option it
  // reads is still loading, instead of throwing. The memo first reads those
  // options (tracked, so it re-runs when they resolve), then builds under the
  // component's owner, so the atoms and memos construction creates outlive
  // the memo. Once built it returns the table without reading anything.
  let built: Table<TFeatures, TData> | undefined;
  const instance = createMemo(() => {
    if (built) {
      return built;
    }

    // Every option but `data`, which construction doesn't read (row models
    // read it later, in their own tracked scopes).
    const { data: _data, ...options } = tableOptions;

    for (const slices of [options.state, options.initialState, options.atoms]) {
      if (slices) {
        // Reads every slice, so the memo tracks them.
        Object.values(slices);
      }
    }

    built = runWithOwner(owner, () => {
      const table = constructTable(resolvedOptions);
      // Published table-core spreads the options into a plain object, which
      // reads each getter once, so `data` and `state` would never change.
      // Swap in an object merged through `mergeOptions`, which keeps the
      // getters live (upstream's table-core merges this way at construction).
      table_setOptions(table, resolvedOptions, { syncExternalState: false });
      return table;
    });
    return built;
  });

  // The table forwards to the built instance. Once built (synchronously,
  // unless an option was loading) it is read directly; before that a read goes
  // through the memo, so it waits like any other pending value.
  const current = () => built ?? instance();

  // Keep the table's base atoms in step with controlled `state`. The state
  // atoms already read controlled values through the merged options proxy,
  // so this doesn't rewrite the options, which would make every row model
  // recompute a second time.
  createRenderEffect(
    // A fresh snapshot each run, so a change to any slice reaches the apply.
    () =>
      [
        current(),
        tableOptions.state ? { ...tableOptions.state } : undefined,
      ] as const,
    ([table, state]) => {
      table_syncExternalStateToBaseAtoms(table as never, state ?? null);
    },
  );

  onCleanup(() => reactivity.unmount?.());

  return new Proxy({} as Table<TFeatures, TData>, {
    // Solid checks whether a computed value is a promise or an async iterable
    // with an untracked read, which gives no table while it is pending.
    get: (_, key) => {
      const table = current() as object | undefined;
      return table && Reflect.get(table, key);
    },
    set: (_, key, value) => Reflect.set(current(), key, value),
    has: (_, key) => {
      const table = current() as object | undefined;
      return !!table && key in table;
    },
    ownKeys: () => Reflect.ownKeys(current()),
    getOwnPropertyDescriptor: (_, key) => {
      const descriptor = Reflect.getOwnPropertyDescriptor(current(), key);

      if (descriptor) {
        descriptor.configurable = true;
      }

      return descriptor;
    },
  });
};
