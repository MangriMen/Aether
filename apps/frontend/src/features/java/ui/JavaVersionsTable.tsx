import type { ComponentProps } from '@solidjs/web';

import { type Component, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { DataTable, QueryBoundary } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useJavaList } from '../api/javaQueries';
import { createJavaVersionsTable } from '../lib/createJavaVersionsTable';
import { useJavaVersionsTableData } from '../lib/useJavaVersionsTableData';

export type JavaVersionsTableProps = ComponentProps<'div'>;

export const JavaVersionsTable: Component<JavaVersionsTableProps> = (props) => {
  const others = omit(props, 'class');

  const [{ t }] = useTranslation();

  const javaVersions = useJavaList();
  const tableData = useJavaVersionsTableData(() => javaVersions.data);

  const table = createJavaVersionsTable({
    data: tableData,
  });

  return (
    <div class={cn('gap-2 flex flex-col', props.class)} {...others}>
      <QueryBoundary
        query={javaVersions}
        fallback={<DataTable table={table} isLoading />}
        errorVariant='inline'
        errorMessage={t('java.loadFailed')}
        retryLabel={t('common.retry')}
      >
        <DataTable table={table} />
      </QueryBoundary>
    </div>
  );
};
