import type { ComponentProps } from '@solidjs/web';

import { useNavigate } from '@solidjs/router';
import { Portal } from '@solidjs/web';
import {
  createMemo,
  createSignal,
  Match,
  Show,
  Switch,
  type Component,
  omit,
} from 'solid-js';

import type { Instance } from '@/features/instance';

import {
  createContentCatalogHref,
  getLoaderContentTypes,
  useInstanceContents,
} from '@/features/content';
import { useTranslation } from '@/shared/i18n';
import { LoadError, SkeletonList } from '@/shared/ui-kit';
import { cn, createDelayedFlag } from '@/shared/utils';

import { getContentBlockKey } from '../model/contentBlock';
import { ContentControls } from './ContentControls';
import { ContentTable } from './ContentTable';
import { InstallContentButton } from './InstallContentButton';

export type ContentTabProps = ComponentProps<'div'> & {
  instance: Instance;
  instancePath?: string;
  /** Where the search and the install button go; above the table when absent. */
  controlsSlot?: HTMLElement;
};

export const ContentTab: Component<ContentTabProps> = (props) => {
  const others = omit(
    props,
    'instance',
    'instancePath',
    'controlsSlot',
    'class',
  );

  const navigate = useNavigate();

  const [{ t }] = useTranslation();

  const blockedReason = () => {
    const key = getContentBlockKey(props.instance.installStage);

    return key && t(key);
  };

  const instanceContent = useInstanceContents(() => props.instance.id);
  const instanceContentArray = createMemo(() => {
    const content = instanceContent.data();

    return content ? Object.values(content) : undefined;
  });
  const showSkeleton = createDelayedFlag(instanceContent.isLoading);

  // A query is typed for one instance's files.
  const instanceId = createMemo(() => props.instance.id);
  const [search, setSearch] = createSignal<string | undefined>(() => {
    instanceId();

    return undefined;
  });

  const handleInstallContent = () =>
    navigate(createContentCatalogHref(props.instance.id));

  const availableContent = () => getLoaderContentTypes(props.instance.loader);

  // The count is read by the prop: read in the call, it would rebuild the controls with every
  // change of the list, and the search field would lose the focus.
  const controls = (contentsCount: () => number) => (
    <ContentControls
      instanceId={props.instance.id}
      contentsCount={contentsCount()}
      search={search()}
      onSearch={setSearch}
      onInstallContentClick={handleInstallContent}
      contentTypes={availableContent()}
      blockedReason={blockedReason()}
    />
  );

  return (
    <div class={cn('gap-4 flex flex-col', props.class)} {...others}>
      <Switch>
        <Match
          when={
            instanceContentArray()?.length ? instanceContentArray() : undefined
          }
        >
          {(items) => (
            <>
              <Show
                when={props.controlsSlot}
                fallback={controls(() => items().length)}
              >
                {(slot) => (
                  <Portal mount={slot()}>
                    {controls(() => items().length)}
                  </Portal>
                )}
              </Show>
              <ContentTable
                data={items()}
                refetch={instanceContent.refetch}
                searchQuery={search()}
                instanceId={props.instance.id}
                instancePath={props.instancePath}
              />
            </>
          )}
        </Match>
        <Match when={instanceContentArray()}>
          <div class='mt-20 gap-4 mx-auto flex flex-col items-center'>
            <span class='text-lg text-muted-foreground'>
              {t('instance.noContent')}
            </span>
            <InstallContentButton
              instanceId={props.instance.id}
              onInstallContentClick={handleInstallContent}
              contentTypes={availableContent()}
              blockedReason={blockedReason()}
            />
          </div>
        </Match>
        <Match when={instanceContent.isFailed()}>
          <LoadError onRetry={instanceContent.refetch} />
        </Match>
        <Match when={showSkeleton()}>
          <SkeletonList itemsCount={5} height={48} radius={6} />
        </Match>
      </Switch>
    </div>
  );
};
