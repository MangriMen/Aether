import type { ComponentProps } from '@solidjs/web';

import { type Component, omit } from 'solid-js';

import type { ContentItem, ContentVersion } from '@/features/content';

import { CombinedPagination, DataTable } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { createContentVersionsTable } from '../lib/createContentVersionsTable';

export type ContentVersionsTableProps = ComponentProps<'div'> & {
  data: ContentVersion[];
  isLoading?: boolean;
  item?: ContentItem;
};

export const ContentVersionsTable: Component<ContentVersionsTableProps> = (
  props,
) => {
  const others = omit(props, 'data', 'isLoading', 'item', 'class');

  const table = createContentVersionsTable({
    data: () => props.data,
    item: () => props.item,
  });

  return (
    <div
      class={cn(
        'gap-2 [@media(min-height:600px)]:gap-4 @container flex flex-col overflow-hidden',
        props.class,
      )}
      {...others}
    >
      <DataTable table={table} isLoading={props.isLoading} />
      <CombinedPagination
        class={cn('self-end', { hidden: table.getPageCount() < 2 })}
        siblingCount={1}
        count={table.getPageCount()}
        page={table.atoms.pagination.get().pageIndex + 1}
        onPageChange={(page) => table.setPageIndex(page - 1)}
      />
    </div>
  );
};
