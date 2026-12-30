import type { JSX } from '@solidjs/web';
import type { Column, FilterFn, RowData, SortFn } from '@tanstack/table-core';

import { sortFn_alphanumeric } from '@tanstack/table-core';
import IconMdiChevronDown from '~icons/mdi/chevron-down';

import type { ContentFile } from '@/features/content';
import type { AppTableFeatures } from '@/shared/ui-kit';

import {
  getContentFileDisplayTitle,
  getContentFileVersionSortValue,
} from '@/features/content';
import { useTranslation } from '@/shared/i18n';
import { Button, Checkbox } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { contentTableColumnHelper } from '../model/contentTableColumnHelper';
import { ContentNameCell } from './ContentNameCell';
import { ContentVersionCell } from './ContentVersionCell';

interface SortableHeaderProps<TData extends RowData> {
  // oxlint-disable-next-line @typescript-eslint/no-explicit-any
  column: Column<AppTableFeatures, TData, any>;
  label: JSX.Element;
}

const SortableHeader = <TData extends RowData>(
  props: SortableHeaderProps<TData>,
) => {
  return (
    <Button
      class='p-0'
      variant='ghost'
      size='sm'
      onClick={() =>
        props.column.toggleSorting(props.column.getIsSorted() === 'asc')
      }
      trailingIcon={() => (
        <IconMdiChevronDown
          class={cn('text-base transition-transform', {
            'rotate-180': props.column.getIsSorted() === 'asc',
          })}
        />
      )}
    >
      {props.label}
    </Button>
  );
};

// table-core keeps the value of an accessor for as long as the row lives, and a file changes
// in place. So the search and the sorting read the file itself.
const sortByFile =
  (
    getValue: (file: ContentFile) => string,
  ): SortFn<AppTableFeatures, ContentFile> =>
  (rowA, rowB) => {
    // The natural order of the built-in: m2 before m10. It compares the values alone.
    const compare = sortFn_alphanumeric.sort as (
      a: string,
      b: string,
    ) => number;

    return compare(
      getValue(rowA.original).toLowerCase(),
      getValue(rowB.original).toLowerCase(),
    );
  };

/** Whether the search shows the file; the table pages by it too. */
export const matchesTitle = (file: ContentFile, query: string): boolean =>
  getContentFileDisplayTitle(file).toLowerCase().includes(query.toLowerCase());

const filterByTitle: FilterFn<AppTableFeatures, ContentFile> = (
  row,
  _columnId,
  query: string,
) => matchesTitle(row.original, query);

export const createContentTableColumns = () =>
  contentTableColumnHelper.columns([
    contentTableColumnHelper.display({
      id: 'select',
      minSize: 40,
      maxSize: 40,
      size: 40,
      header: (props) => {
        const [{ t }] = useTranslation();
        return (
          <div class='flex items-center justify-center'>
            <Checkbox
              checked={props.table.getIsAllPageRowsSelected()}
              indeterminate={
                props.table.getIsSomePageRowsSelected() &&
                !props.table.getIsAllPageRowsSelected()
              }
              onChange={(value) => props.table.toggleAllPageRowsSelected(value)}
              aria-label={t('common.selectAll')}
            />
          </div>
        );
      },
      cell: (props) => {
        const [{ t }] = useTranslation();
        return (
          <div class='flex items-center justify-center'>
            <Checkbox
              checked={props.row.getIsSelected()}
              onChange={(value) => props.row.toggleSelected(value)}
              aria-label={t('common.selectRow')}
            />
          </div>
        );
      },
    }),

    contentTableColumnHelper.accessor(getContentFileDisplayTitle, {
      id: 'name',
      filterFn: filterByTitle,
      sortFn: sortByFile(getContentFileDisplayTitle),
      header: (props) => {
        const [{ t }] = useTranslation();
        return (
          <SortableHeader column={props.column} label={t('common.content')} />
        );
      },
      cell: (props) => <ContentNameCell file={props.row.original} />,
    }),

    contentTableColumnHelper.accessor(getContentFileVersionSortValue, {
      id: 'version',
      sortFn: sortByFile(getContentFileVersionSortValue),
      header: (props) => {
        const [{ t }] = useTranslation();
        return (
          <SortableHeader column={props.column} label={t('common.version')} />
        );
      },
      cell: (props) => <ContentVersionCell file={props.row.original} />,
    }),

    contentTableColumnHelper.accessor('contentType', {
      id: 'type',
      size: 100,
      maxSize: 100,
      header: (props) => {
        const [{ t }] = useTranslation();
        return (
          <SortableHeader column={props.column} label={t('common.type')} />
        );
      },
      cell: (props) => {
        const [{ t }] = useTranslation();
        return (
          <span class='text-muted-foreground'>
            {t(`content.${props.getValue()}`)}
          </span>
        );
      },
    }),
  ]);
