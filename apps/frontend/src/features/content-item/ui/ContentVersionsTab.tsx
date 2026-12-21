import type { ComponentProps } from '@solidjs/web';

import { useParams } from '@solidjs/router';
import { createMemo, Show, type Component, omit } from 'solid-js';

import { useContentContext, useContentVersions } from '@/features/content';
import { useTranslation } from '@/shared/i18n';
import { isQueryLoading, loadedData } from '@/shared/query';
import { LoadError } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { ContentItemPageTabProps } from '../model/contentItemPageTabs';

import { ContentVersionsTable } from './ContentVersionsTable';
import { ContentVersionView } from './ContentVersionView';

export type ContentVersionsTabProps = ComponentProps<'div'> &
  ContentItemPageTabProps;

export const ContentVersionsTab: Component<ContentVersionsTabProps> = (
  props,
) => {
  const others = omit(props, 'item', 'class');

  const [{ t }] = useTranslation();
  const [context] = useContentContext();
  const params = useParams();

  const versions = useContentVersions(() =>
    props.item?.id && context.providerId
      ? {
          contentId: props.item?.id,
          providerId: context.providerId,
        }
      : undefined,
  );

  const versionsData = createMemo(() => loadedData(versions) ?? []);
  const hasLoadError = () => versions.isError && !loadedData(versions);

  return (
    <div class={cn('flex flex-col', props.class)} {...others}>
      {/* Hidden, not unmounted, while a version is open: Back keeps the page and the sort. */}
      <Show
        when={!hasLoadError()}
        fallback={
          <div
            class={cn('py-8 flex grow items-center justify-center', {
              hidden: Boolean(params.versionId),
            })}
          >
            <LoadError
              message={t('common.loadFailed')}
              retryLabel={t('common.retry')}
              onRetry={() => void versions.refetch()}
            />
          </div>
        }
      >
        <ContentVersionsTable
          class={cn({ hidden: Boolean(params.versionId) })}
          data={versionsData()}
          contentType={props.item?.contentType}
          isLoading={isQueryLoading(versions)}
        />
      </Show>
      <Show when={params.versionId}>
        {(versionId) => (
          <ContentVersionView
            class='min-h-0 flex-1 overflow-auto'
            versionId={versionId()}
            item={props.item}
          />
        )}
      </Show>
    </div>
  );
};
