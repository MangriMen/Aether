import type { ComponentProps } from '@solidjs/web';

import { createMemo, For, Show, splitProps, type Component } from 'solid-js';

import { type ContentType } from '@/features/content';
import { useTranslation } from '@/shared/i18n';
import { CombinedPagination, Skeleton } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { ContentSearch } from './ContentSearch';
import { ItemsPerPageSelect } from './ItemsPerPageSelect';

export type ContentFiltersProps = ComponentProps<'div'> & {
  page: number;
  pageSize: number;
  pageCount: number | undefined;
  searchQuery?: string;
  onSearch: (query: string) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  contentType?: ContentType;
  isLoading?: boolean;
};

const DEFAULT_PAGINATION_COUNT_ARRAY = Array.from({ length: 6 });

export const ContentSearchCard: Component<ContentFiltersProps> = (props) => {
  const [{ t }] = useTranslation();
  const [local, others] = splitProps(props, [
    'page',
    'pageCount',
    'pageSize',
    'searchQuery',
    'onSearch',
    'onPageChange',
    'onPageSizeChange',
    'contentType',
    'isLoading',
    'class',
  ]);

  const fixedPageCount = createMemo(() =>
    !local.pageCount || local.pageCount < 1 ? 1 : local.pageCount,
  );
  const isPaginationDisabled = createMemo(
    () => !!local.isLoading || !local.pageCount || local.pageCount < 1,
  );

  return (
    <div class={cn('gap-2 flex justify-between', local.class)} {...others}>
      <ContentSearch
        value={local.searchQuery ?? ''}
        contentType={local.contentType}
        onSearch={local.onSearch}
      />
      <div class='gap-2 flex justify-between'>
        <ItemsPerPageSelect
          value={local.pageSize}
          onChange={local.onPageSizeChange}
        />

        <Show
          when={local.pageCount !== undefined}
          fallback={
            <div class='gap-1 flex h-full'>
              <For each={DEFAULT_PAGINATION_COUNT_ARRAY}>
                {() => <Skeleton width={40} radius={6} />}
              </For>
            </div>
          }
        >
          <CombinedPagination
            siblingCount={1}
            count={fixedPageCount()}
            page={local.page}
            onPageChange={local.onPageChange}
            disabled={isPaginationDisabled()}
            aria-label={t('pagination.label')}
          />
        </Show>
      </div>
    </div>
  );
};
