import type {
  Cell,
  CellData,
  Header,
  RowData,
  TableFeatures,
} from '@tanstack/table-core';
import type { Component, JSX } from 'solid-js';

import { createComponent, Match, Switch } from 'solid-js';

const flexRender = <TProps,>(
  Comp: ((props: TProps) => JSX.Element) | JSX.Element | undefined,
  props: TProps,
): JSX.Element => {
  if (Comp === null || Comp === undefined) {
    return null;
  }

  if (typeof Comp === 'function') {
    return createComponent(
      Comp as Component<Record<string, unknown>>,
      props as Record<string, unknown>,
    );
  }

  return Comp;
};

export type FlexRenderProps<
  TFeatures extends TableFeatures,
  TData extends RowData,
  TValue extends CellData = CellData,
> =
  | {
      cell: Cell<TFeatures, TData, TValue>;
      header?: never;
      footer?: never;
    }
  | {
      header: Header<TFeatures, TData, TValue>;
      cell?: never;
      footer?: never;
    }
  | {
      footer: Header<TFeatures, TData, TValue>;
      cell?: never;
      header?: never;
    };

/** Renders a cell, header or footer through its column definition. */
export const FlexRender = <
  TFeatures extends TableFeatures,
  TData extends RowData,
  TValue extends CellData = CellData,
>(
  props: FlexRenderProps<TFeatures, TData, TValue>,
): JSX.Element => (
  <Switch>
    <Match when={'cell' in props && props.cell} keyed>
      {(cell) => flexRender(cell.column.columnDef.cell, cell.getContext())}
    </Match>
    <Match when={'header' in props && props.header} keyed>
      {(header) =>
        flexRender(header.column.columnDef.header, header.getContext())
      }
    </Match>
    <Match when={'footer' in props && props.footer} keyed>
      {(footer) =>
        flexRender(footer.column.columnDef.footer, footer.getContext())
      }
    </Match>
  </Switch>
);
