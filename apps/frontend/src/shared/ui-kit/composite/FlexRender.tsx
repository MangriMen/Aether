import type { JSX } from '@solidjs/web';
import type {
  Cell,
  CellData,
  Header,
  RowData,
  TableFeatures,
} from '@tanstack/table-core';

import { createMemo, Match, Switch } from 'solid-js';

import { isNil } from '@/shared/utils';

// Port of the Solid 2 adapter in TanStack/table#6648 (ryansolid/table@solid-table-solid-2).

/**
 * Renders in a memo of its own, so a template runs again only when what it
 * reads changes. Called straight from the effect that inserts the child, it
 * would also track what the effect unwraps from the components it returns
 * (a menu's open state), and each such change would build them anew.
 */
const reactiveChild = (render: () => JSX.Element) => {
  const rendered = createMemo(render);

  return rendered as unknown as JSX.Element;
};

const flexRender = <TProps,>(
  Comp: ((props: TProps) => JSX.Element) | JSX.Element | undefined,
  props: TProps,
): JSX.Element => {
  if (isNil(Comp)) {
    return null;
  }

  // A template is a render function: calling it inside the memo tracks its reads.
  if (typeof Comp === 'function') {
    return (Comp as (props: TProps) => JSX.Element)(props);
  }

  return Comp;
};

type FlexRenderProps<
  TFeatures extends TableFeatures,
  TData extends RowData,
  TValue extends CellData = CellData,
> =
  | { cell: Cell<TFeatures, TData, TValue>; header?: never }
  | { header: Header<TFeatures, TData, TValue>; cell?: never };

/**
 * Renders a cell or a header through its column definition. Footers and
 * grouped or aggregated cells are not supported, because no table uses them.
 */
export const FlexRender = <
  TFeatures extends TableFeatures,
  TData extends RowData,
  TValue extends CellData = CellData,
>(
  props: FlexRenderProps<TFeatures, TData, TValue>,
): JSX.Element => (
  <Switch>
    {/* Keyed, so a new cell or header instance under the same slot re-renders. */}
    <Match when={'cell' in props && props.cell} keyed>
      {(cell) =>
        reactiveChild(() =>
          flexRender(cell.column.columnDef.cell, cell.getContext()),
        )
      }
    </Match>
    <Match when={'header' in props && props.header} keyed>
      {(header) =>
        reactiveChild(() =>
          flexRender(header.column.columnDef.header, header.getContext()),
        )
      }
    </Match>
  </Switch>
);
