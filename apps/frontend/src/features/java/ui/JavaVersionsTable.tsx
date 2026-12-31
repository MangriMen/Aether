import type { ComponentProps } from '@solidjs/web';

import { createMemo, Show, type Component, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { DataTable, LoadError } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useJavaList } from '../api/javaQueries';
import { createJavaVersionsTable } from '../lib/createJavaVersionsTable';
import { useJavaVersionsTableData } from '../lib/useJavaVersionsTableData';

export type JavaVersionsTableProps = ComponentProps<'div'>;

/**
 * In a narrow table a row is a block: the version and its buttons, the path under them, too
 * little room being left for it between the columns. The headers go, having no columns to name.
 */
const NARROW_ROWS_CLASS = `
  @max-lg:block @max-lg:[&_tbody]:block @max-lg:[&_thead]:hidden
  @max-lg:[&_tbody_tr]:grid @max-lg:[&_tbody_tr]:grid-cols-[1fr_auto_auto]
  @max-lg:[&_tbody_tr]:items-center @max-lg:[&_tbody_td]:py-1
`;

export const JavaVersionsTable: Component<JavaVersionsTableProps> = (props) => {
  const others = omit(props, 'class');

  const [{ t }] = useTranslation();

  const javaVersions = useJavaList();
  const tableData = useJavaVersionsTableData(javaVersions.data);

  const table = createJavaVersionsTable({
    data: tableData,
  });

  // A retry is a first load again: the error stays, its button busy, until the answer.
  const showsError = createMemo<boolean>(
    (shown) => javaVersions.isFailed() || (!!shown && javaVersions.isLoading()),
  );

  return (
    <div class={cn('gap-2 @container flex flex-col', props.class)} {...others}>
      <Show
        when={!showsError()}
        fallback={
          <LoadError
            variant='inline'
            message={t('java.loadFailed')}
            retrying={javaVersions.isFetching()}
            onRetry={javaVersions.refetch}
          />
        }
      >
        <DataTable
          class='rounded-lg bg-surface'
          table={table}
          tableClass={NARROW_ROWS_CLASS}
          isLoading={javaVersions.data() === undefined}
        />
      </Show>
    </div>
  );
};
