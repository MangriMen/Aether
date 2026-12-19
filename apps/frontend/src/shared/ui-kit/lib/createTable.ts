import type {
  RowData,
  Table,
  TableFeatures,
  TableOptions,
} from '@tanstack/table-core';

import { constructTable } from '@tanstack/table-core';
import {
  createComputed,
  getOwner,
  mergeProps,
  onCleanup,
  untrack,
} from 'solid-js';

import { createSolidReactivity } from './createSolidReactivity';

/**
 * Creates a table whose state is backed by Solid signals. Options may be
 * reactive: getters on `tableOptions` are read again when their signals change.
 */
export const createTable = <
  TFeatures extends TableFeatures,
  TData extends RowData,
>(
  tableOptions: TableOptions<TFeatures, TData>,
): Table<TFeatures, TData> => {
  const reactivity = createSolidReactivity(getOwner());

  const mergedOptions = mergeProps(tableOptions, {
    features: {
      coreReactivityFeature: reactivity,
      ...tableOptions.features,
    },
  }) as TableOptions<TFeatures, TData>;

  const resolvedOptions = mergeProps(
    {
      mergeOptions: (
        defaultOptions: object,
        options: object,
      ): Record<string, unknown> => mergeProps(defaultOptions, options),
    },
    mergedOptions,
  ) as TableOptions<TFeatures, TData>;

  const table = constructTable(resolvedOptions);

  // Keeps the table in step with the options, including controlled `state`.
  createComputed(() => {
    const userState = tableOptions.state;

    if (userState) {
      // Reading every value subscribes this computation to each of them.
      Object.values(userState);
    }

    untrack(() => {
      table.setOptions(
        // eslint-disable-next-line solid/reactivity
        (prev) => mergeProps(prev, mergedOptions) as typeof prev,
      );
    });
  });

  onCleanup(() => reactivity.unmount?.());

  return table;
};
