import type { Component } from 'solid-js';

import { type ContentFile } from '@/features/content';
import { useTranslation } from '@/shared/i18n';
import { CombinedPagination, DataTable } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { createContentTable } from '../lib/createContentTable';
import { ContentActions } from './ContentActions';
import { HeaderActions } from './HeaderActions';
import { SelectionToolbar } from './SelectionToolbar';

export type ContentTableProps = {
  data: ContentFile[];
  searchQuery?: string;
  refetch?: () => void;
  instanceId: string;
  instancePath?: string;
};

export const ContentTable: Component<ContentTableProps> = (props) => {
  const [{ t }] = useTranslation();

  const table = createContentTable({
    headerActions: (localProps) => <HeaderActions {...localProps} />,
    contentActions: (localProps) => (
      <ContentActions
        instanceId={props.instanceId}
        instancePath={props.instancePath}
        content={localProps.file}
      />
    ),
    data: () => props.data,
    refetch: () => props.refetch?.(),
    instanceId: () => props.instanceId,
    searchQuery: () => props.searchQuery,
  });

  let tableElement: HTMLDivElement | undefined;

  // A selected file can stop matching the search when its title arrives. A bulk action must
  // not touch what the list does not show.
  const selectedRows = () => table.getFilteredSelectedRowModel();

  const clearSelection = () => {
    table.resetRowSelection(true);
    // The toolbar the focus was in is gone; hand it to the checkbox it replaced.
    tableElement?.querySelector<HTMLInputElement>('thead input')?.focus();
  };

  return (
    <>
      <span class='sr-only' role='status'>
        {selectedRows().rows.length > 0
          ? t('instance.selectedContents', {
              selected: selectedRows().rows.length,
              total: table.getFilteredRowModel().rows.length,
            })
          : ''}
      </span>
      <DataTable
        ref={(element) => (tableElement = element)}
        class='rounded-lg bg-surface'
        // The rows have no fill of their own: the backing is that of the whole table.
        tableClass='
          [&_tbody_tr]:bg-transparent [&_tbody_tr:hover]:bg-secondary/hover
          [&_tbody_tr[data-state=selected]]:bg-secondary/secondary
        '
        table={table}
        headerBar={{
          afterColumn: 'select',
          show: selectedRows().rows.length > 0,
          content: () => (
            <SelectionToolbar
              instanceId={props.instanceId}
              selectedRows={selectedRows()}
              totalCount={table.getFilteredRowModel().rows.length}
              onSelectAll={() => table.toggleAllRowsSelected(true)}
              onClear={clearSelection}
            />
          ),
        }}
      />
      <CombinedPagination
        class={cn('self-end', { hidden: table.getPageCount() < 2 })}
        siblingCount={1}
        count={table.getPageCount()}
        page={table.atoms.pagination.get().pageIndex + 1}
        onPageChange={(page) => table.setPageIndex(page - 1)}
      />
    </>
  );
};
