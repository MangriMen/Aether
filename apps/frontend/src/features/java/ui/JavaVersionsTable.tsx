import type { ComponentProps } from '@solidjs/web';

import { Match, Switch, type Component, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { loadedData } from '@/shared/query';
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
  const tableData = useJavaVersionsTableData(() => loadedData(javaVersions));

  const table = createJavaVersionsTable({
    data: tableData,
  });

  return (
    <div class={cn('gap-2 flex flex-col', props.class)} {...others}>
      <Switch
        fallback={
          <DataTable
            table={table}
            isLoading={javaVersions.isLoading && !javaVersions.isError}
          />
        }
      >
        <Match when={javaVersions.isError && !loadedData(javaVersions)}>
          <LoadError
            variant='inline'
            message={t('java.loadFailed')}
            retryLabel={t('common.retry')}
            onRetry={() => void javaVersions.refetch()}
          />
        </Match>
      </Switch>
    </div>
  );
};
