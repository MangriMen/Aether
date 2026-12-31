import type { ComponentProps, JSX } from '@solidjs/web';
import type {
  Column,
  ColumnDef,
  HeaderGroup,
  Row,
  RowData,
  Table as SolidTable,
} from '@tanstack/table-core';
import type { Accessor } from 'solid-js';

import { createMemo, For, Show, Switch, Match, untrack, omit } from 'solid-js';

import { cn } from '@/shared/utils';

import type { AppTableFeatures } from '../model/tableFeatures';

import { createTable } from '../lib/createTable';
import { appTableFeatures } from '../model/tableFeatures';
import { Skeleton } from '../primitives/Skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../primitives/Table';
import { useUiKitLabels } from '../primitives/UiKitLabels';
import { FlexRender } from './FlexRender';

// Tables passed to DataTable may enable more features than this set.
type DataTableFeatures = AppTableFeatures;

const getSharedColumnsStyles = <TData extends RowData>(
  column: Column<DataTableFeatures, TData, unknown>,
): JSX.CSSProperties => {
  const { stretch, center } = column.columnDef.meta ?? {};
  const { maxSize, minSize } = column.columnDef;

  if (stretch) {
    return {
      'text-align': center ? 'center' : undefined,
      width: '100%',
      'min-width': `${minSize ?? 150}px`,
      'max-width': '0px',
    };
  }

  return {
    'text-align': center ? 'center' : undefined,
    'max-width': maxSize ? `${maxSize}px` : undefined,
    'min-width': minSize ? `${minSize}px` : undefined,
  };
};

const createDefaultTable = <TData extends RowData>(
  data: Accessor<TData[] | undefined>,
  // oxlint-disable-next-line @typescript-eslint/no-explicit-any
  columns: Accessor<ColumnDef<DataTableFeatures, TData, any>[]>,
) => {
  return createTable({
    features: appTableFeatures,
    manualPagination: true,
    get data() {
      return data() ?? [];
    },
    get columns() {
      return columns();
    },
  });
};

/**
 * Takes the header cells after one column over with a single cell of its own, for as long as
 * `show` is true. The row keeps its height, so nothing around the table moves.
 */
export type DataTableHeaderBar = {
  /** Id of the last column that stays; the bar replaces the ones after it. */
  afterColumn: string;
  show: boolean;
  content: () => JSX.Element;
};

type BaseDataTableProps = {
  class?: string;
  headerBar?: DataTableHeaderBar;
  tableClass?: string;
  isLoading?: boolean;
  noContentPlaceholder?: string;
};

type DataTableProps<TData extends RowData> = BaseDataTableProps &
  (
    | {
        data: TData[];
        // oxlint-disable-next-line @typescript-eslint/no-explicit-any
        columns: ColumnDef<DataTableFeatures, TData, any>[];
        table?: never;
      }
    | {
        table: SolidTable<DataTableFeatures, TData>;
        data?: never;
        columns?: never;
      }
  );

export const DataTable = <TData extends RowData>(
  props: ComponentProps<'div'> & DataTableProps<TData>,
) => {
  const others = omit(
    props,
    'class',
    'headerBar',
    'tableClass',
    'columns',
    'isLoading',
    'noContentPlaceholder',
    'data',
    'table',
  );

  const labels = useUiKitLabels();

  // One table per provided table or per mount: the getters below keep data and columns live,
  // so a new data array must not build a new table.
  const getTable = createMemo(() => {
    if (props.table) {
      return props.table;
    }

    if (!untrack(() => props.data && props.columns)) {
      throw new Error("If table not provided, 'data' and 'columns' must be");
    }

    return untrack(() =>
      createDefaultTable(
        () => props.data,
        () => props.columns!,
      ),
    );
  });

  const columnsData = createMemo(() => {
    const visibleLeafColumns = getTable().getVisibleLeafColumns();
    const columnStyles: Record<string, JSX.CSSProperties> = {};

    visibleLeafColumns.forEach((column) => {
      columnStyles[column.id] = getSharedColumnsStyles(column);
    });

    return {
      columnStyles,
      visibleColumns: visibleLeafColumns,
      columnsCount: visibleLeafColumns.length,
    };
  });

  return (
    <div
      class={cn('rounded-md relative w-full overflow-auto border', props.class)}
      {...others}
    >
      <Table class={props.tableClass} disableWrapper>
        <TableHeader class='top-0 bg-popover sticky z-10'>
          <For each={getTable().getHeaderGroups()}>
            {(headerGroup) => (
              <DataTableHeaderRow
                headerGroup={headerGroup}
                cellStyles={columnsData().columnStyles}
                bar={props.headerBar}
              />
            )}
          </For>
        </TableHeader>
        <TableBody>
          <Switch>
            <Match when={Boolean(props.isLoading)}>
              <TableSkeleton
                rowsCount={6}
                visibleColumns={columnsData().visibleColumns}
                columnStyles={columnsData().columnStyles}
              />
            </Match>

            <Match when={!props.isLoading && getTable().getRowCount() === 0}>
              <TableStatusMessage colspan={columnsData().columnsCount}>
                {props.noContentPlaceholder ?? labels.noData}
              </TableStatusMessage>
            </Match>

            <Match when>
              <For each={getTable().getRowModel().rows}>
                {(row) => (
                  <DataTableRow
                    row={row}
                    cellStyles={columnsData().columnStyles}
                  />
                )}
              </For>
            </Match>
          </Switch>
        </TableBody>
      </Table>
    </div>
  );
};

interface DataTableHeaderRowProps<TData extends RowData> {
  headerGroup: HeaderGroup<DataTableFeatures, TData>;
  cellStyles: Record<string, JSX.CSSProperties>;
  bar?: DataTableHeaderBar;
}

export const DataTableHeaderRow = <TData extends RowData>(
  props: DataTableHeaderRowProps<TData>,
) => {
  // Memos on plain values: `props.bar` is a new object after every change of what it reads, and
  // the kept cells (the select-all checkbox among them) must not be rebuilt because of that.
  const afterColumn = createMemo(() => props.bar?.afterColumn);
  const barShown = createMemo(() => !!props.bar?.show);

  const split = createMemo(() => {
    const headers = props.headerGroup.headers;
    const index = afterColumn()
      ? headers.findIndex((header) => header.column.id === afterColumn())
      : -1;

    return index === -1
      ? { kept: headers, replaced: [] }
      : {
          kept: headers.slice(0, index + 1),
          replaced: headers.slice(index + 1),
        };
  });

  const renderHeaders = (headers: typeof props.headerGroup.headers) => (
    <For each={headers}>
      {(header) => (
        <TableHead
          class={header.column.columnDef.meta?.class}
          colspan={header.colSpan}
          style={props.cellStyles[header.column.id]}
        >
          <Show when={!header.isPlaceholder}>
            <FlexRender header={header} />
          </Show>
        </TableHead>
      )}
    </For>
  );

  return (
    <TableRow class='group'>
      {renderHeaders(split().kept)}
      <Show
        when={barShown() && split().replaced.length > 0}
        fallback={renderHeaders(split().replaced)}
      >
        {/* A cell rather than a column header: it must not name the columns under it. */}
        <TableHead role='cell' colspan={split().replaced.length} class='py-0'>
          {props.bar?.content()}
        </TableHead>
      </Show>
    </TableRow>
  );
};

interface DataTableRowProps<TData extends RowData> {
  row: Row<DataTableFeatures, TData>;
  cellStyles: Record<string, JSX.CSSProperties>;
}

const DataTableRow = <TData extends RowData>(
  props: DataTableRowProps<TData>,
) => {
  return (
    <TableRow
      class='group bg-secondary/card'
      data-state={props.row.getIsSelected() && 'selected'}
    >
      <For each={props.row.getVisibleCells()}>
        {(cell) => (
          <TableCell
            class={cell.column.columnDef.meta?.class}
            style={props.cellStyles[cell.column.id]}
          >
            <FlexRender cell={cell} />
          </TableCell>
        )}
      </For>
    </TableRow>
  );
};

interface TableStatusMessageProps {
  colspan: number;
}

const TableStatusMessage = (
  props: ComponentProps<'tr'> & TableStatusMessageProps,
) => {
  const others = omit(props, 'colspan', 'children');

  return (
    <TableRow {...others}>
      <TableCell colspan={props.colspan} class='h-24 text-center'>
        {props.children}
      </TableCell>
    </TableRow>
  );
};

interface TableSkeletonProps<TData extends RowData> {
  rowsCount: number;
  visibleColumns: Column<DataTableFeatures, TData, unknown>[];
  columnStyles: Record<string, JSX.CSSProperties>;
}

const TableSkeleton = <TData extends RowData>(
  props: TableSkeletonProps<TData>,
) => {
  const rowIndices = createMemo(() =>
    Array.from({ length: props.rowsCount }, () => 0),
  );

  return (
    <For each={rowIndices()}>
      {() => (
        <TableRow class='bg-secondary/card'>
          <For each={props.visibleColumns}>
            {(column) => (
              <TableCell
                class={column.columnDef.meta?.class}
                style={props.columnStyles[column.id]}
              >
                <Skeleton height={32} radius={6} />
              </TableCell>
            )}
          </For>
        </TableRow>
      )}
    </For>
  );
};
