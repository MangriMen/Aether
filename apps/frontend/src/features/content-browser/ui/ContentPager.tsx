import { createMemo, For, Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { CombinedPagination, Skeleton } from '@/shared/ui-kit';

import { ItemsPerPageSelect } from './ItemsPerPageSelect';

export type ContentPagerProps = {
  page: number;
  pageSize: number;
  pageCount: number | undefined;
  isLoading?: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
};

const DEFAULT_PAGINATION_COUNT_ARRAY = Array.from({ length: 6 });

export const ContentPager: Component<ContentPagerProps> = (props) => {
  const [{ t }] = useTranslation();

  const fixedPageCount = createMemo(() =>
    !props.pageCount || props.pageCount < 1 ? 1 : props.pageCount,
  );
  const isPaginationDisabled = createMemo(
    () => !!props.isLoading || !props.pageCount || props.pageCount < 1,
  );

  return (
    <div class='gap-2 flex flex-wrap justify-end'>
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
  );
};
