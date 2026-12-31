import type { ComponentProps } from '@solidjs/web';

import { useParams } from '@solidjs/router';
import { createMemo, Show, type Component, omit } from 'solid-js';

import { useContentContext, useContentVersions } from '@/features/content';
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

  const versionsData = createMemo(() => versions.data() ?? []);

  return (
    <div class={cn('flex flex-col', props.class)} {...others}>
      {/* Hidden, not unmounted, while a version is open: Back keeps the page and the sort. */}
      <Show
        when={!versions.isFailed()}
        fallback={
          <div
            class={cn('py-8 mb-page flex grow items-center justify-center', {
              hidden: Boolean(params.versionId),
            })}
          >
            <LoadError onRetry={versions.refetch} />
          </div>
        }
      >
        <ContentVersionsTable
          class={cn('pb-page', { hidden: Boolean(params.versionId) })}
          data={versionsData()}
          item={props.item}
          isLoading={versions.isLoading()}
        />
      </Show>
      <Show when={params.versionId}>
        {(versionId) => (
          <ContentVersionView
            class='page-end min-h-0 flex-1 overflow-auto'
            versionId={versionId()}
            item={props.item}
          />
        )}
      </Show>
    </div>
  );
};
