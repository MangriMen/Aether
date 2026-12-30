import type { ComponentProps } from '@solidjs/web';

import { createMemo, Show, type Component, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { DataTable, LoadError } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useJavaList } from '../api/javaQueries';
import { createJavaVersionsTable } from '../lib/createJavaVersionsTable';
import { useJavaVersionsTableData } from '../lib/useJavaVersionsTableData';

export type JavaVersionsTableProps = ComponentProps<'div'>;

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
    <div class={cn('gap-2 flex flex-col', props.class)} {...others}>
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
          isLoading={javaVersions.data() === undefined}
        />
      </Show>
    </div>
  );
};
