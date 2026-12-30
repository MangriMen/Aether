import type { ComponentProps } from '@solidjs/web';

import { createMemo, For, Show, type Component, omit } from 'solid-js';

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
  const others = omit(
    props,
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
  );

  const fixedPageCount = createMemo(() =>
    !props.pageCount || props.pageCount < 1 ? 1 : props.pageCount,
  );
  const isPaginationDisabled = createMemo(
    () => !!props.isLoading || !props.pageCount || props.pageCount < 1,
  );

  return (
    <div class={cn('gap-2 flex justify-between', props.class)} {...others}>
      <ContentSearch
        value={props.searchQuery ?? ''}
        contentType={props.contentType}
        onSearch={props.onSearch}
      />
      <div class='gap-2 flex justify-between'>
        <ItemsPerPageSelect
          value={props.pageSize}
          onChange={props.onPageSizeChange}
        />

        <Show
          when={props.pageCount !== undefined}
          fallback={
            // A search that failed has no pages to wait for.
            <Show when={props.isLoading}>
              <div class='gap-1 flex h-full'>
                <For each={DEFAULT_PAGINATION_COUNT_ARRAY}>
                  {() => <Skeleton width={40} radius={6} />}
                </For>
              </div>
            </Show>
          }
        >
          <CombinedPagination
            siblingCount={1}
            count={fixedPageCount()}
            page={props.page}
            onPageChange={props.onPageChange}
            disabled={isPaginationDisabled()}
            aria-label={t('pagination.label')}
          />
        </Show>
      </div>
    </div>
  );
};
