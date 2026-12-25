import type {
  ColumnFiltersState,
  SortingState,
  RowSelectionState,
  PaginationState,
  Table,
  Updater,
} from '@tanstack/table-core';
import type { Accessor, Component } from 'solid-js';

import { functionalUpdate } from '@tanstack/table-core';
import { createMemo, createSignal } from 'solid-js';

import type { ContentFile } from '@/features/content';
import type { AppTableFeatures } from '@/shared/ui-kit';

import {
  getContentFileDisplayTitle,
  getContentFileVersionSortValue,
} from '@/features/content';
import { appTableFeatures, createTable } from '@/shared/ui-kit';

import { contentTableColumnHelper } from '../model/contentTableColumnHelper';
import { createContentTableColumns } from '../ui/createContentTableColumns';

const PAGE_SIZE = 20;

export interface CreateContentTableProps {
  headerActions: Component<{
    refetch?: () => void;
  }>;
  contentActions: Component<{ file: ContentFile }>;
  data: Accessor<ContentFile[]>;
  refetch: () => void;
  /** The selection belongs to one instance, so it is dropped when this changes. */
  instanceId?: Accessor<string>;
  /** Filters the rows by name. */
  searchQuery?: Accessor<string | undefined>;
}

export const createContentTable = (props: CreateContentTableProps) => {
  const instanceId = createMemo(() => props.instanceId?.());
  const searchQuery = createMemo(() => props.searchQuery?.());
  // No search and an empty one filter the same, so going between them keeps the page.
  const nameFilter = createMemo(() => searchQuery() ?? '');

  // A new object drops the selection: rows the search hides would stay selected otherwise,
  // and a bulk action would still touch them.
  const selectionScope = createMemo(() => ({
    instanceId: instanceId(),
    searchQuery: searchQuery(),
  }));
  const [selection, setSelection] = createSignal<{
    scope: ReturnType<typeof selectionScope>;
    rows: RowSelectionState;
  }>((previous) => {
    const scope = selectionScope();
    const paths = new Set(props.data().map((file) => file.contentPath));

    if (previous?.scope !== scope) {
      return { scope, rows: {} };
    }

    // A removed file is forgotten: the same path added again would arrive selected.
    const kept = Object.entries(previous.rows).filter(([path]) =>
      paths.has(path),
    );

    return kept.length === Object.keys(previous.rows).length
      ? previous
      : { scope, rows: Object.fromEntries(kept) };
  });

  const setRowSelection = (updater: Updater<RowSelectionState>) => {
    setSelection((current) => ({
      scope: current.scope,
      rows: functionalUpdate(updater, current.rows),
    }));
  };

  const columns = createMemo(() => {
    const actionsColumn = contentTableColumnHelper.display({
      id: 'actions',
      size: 116,
      maxSize: 116,
      header: () => (
        <div class='flex justify-end'>
          <props.headerActions refetch={props.refetch} />
        </div>
      ),
      cell: (cellProps) => (
        <div class='flex justify-end'>
          <props.contentActions file={cellProps.row.original} />
        </div>
      ),
    });

    return [...createContentTableColumns(), actionsColumn];
  });

  const [sorting, setSorting] = createSignal<SortingState>([
    { desc: false, id: 'name' },
  ]);
  // A file changes in place when its title or version arrives, and table-core sees only new
  // lists and new state. A sortable column whose value can change in place belongs here.
  const rowKeys = createMemo(() =>
    props
      .data()
      .map(
        (file) =>
          `${getContentFileDisplayTitle(file)}\0${getContentFileVersionSortValue(file)}`,
      )
      .join('\n'),
  );
  // New whenever the keys are, so the rows are filtered and sorted again. Never empty for the
  // same reason: an empty search matches every row.
  const columnFilters = createMemo<ColumnFiltersState>(() => {
    rowKeys();

    return [{ id: 'name', value: nameFilter() }];
  });
  // A new object sends the table back to the first page.
  const pageScope = createMemo(() => ({
    instanceId: instanceId(),
    nameFilter: nameFilter(),
    sorting: sorting(),
  }));

  // The page is reset here and not by table-core, which does it for any new list of files.
  const built: { table?: Table<AppTableFeatures, ContentFile> } = {};

  const [paging, setPaging] = createSignal<{
    scope: ReturnType<typeof pageScope>;
    pagination: PaginationState;
  }>((previous) => {
    const scope = pageScope();
    // Read before the table exists too: otherwise fewer rows would not run this again.
    rowKeys();

    if (previous?.scope !== scope) {
      return { scope, pagination: { pageIndex: 0, pageSize: PAGE_SIZE } };
    }

    const { pageIndex, pageSize } = previous.pagination;
    // Not `getPageCount`, which reads the pagination this is computing.
    const pages = built.table
      ? Math.ceil(built.table.getRowCount() / pageSize)
      : 0;

    // Kept as written, so the page does not jump forward when the list grows back.
    return pages > 0 && pageIndex >= pages
      ? { scope, pagination: { pageIndex: pages - 1, pageSize } }
      : previous;
  });

  const setPagination = (updater: Updater<PaginationState>) => {
    setPaging((current) => {
      const pagination = functionalUpdate(updater, current.pagination);

      return pagination === current.pagination
        ? current
        : { scope: current.scope, pagination };
    });
  };

  const table = createTable({
    features: appTableFeatures,
    get data() {
      return props.data();
    },
    get columns() {
      return columns();
    },
    onSortingChange: setSorting,
    // Selection is keyed by path, so it survives the data coming back in another order.
    getRowId: (row) => row.contentPath,
    onRowSelectionChange: setRowSelection,
    onPaginationChange: setPagination,
    autoResetPageIndex: false,
    state: {
      get pagination() {
        return paging().pagination;
      },
      get sorting() {
        return sorting();
      },
      get columnFilters() {
        return columnFilters();
      },
      get rowSelection() {
        return selection().rows;
      },
    },
  });
  built.table = table;

  return table;
};
