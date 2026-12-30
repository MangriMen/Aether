import type { ComponentProps } from '@solidjs/web';

import { useNavigate } from '@solidjs/router';
import {
  createMemo,
  createSignal,
  Match,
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
};

export const ContentTab: Component<ContentTabProps> = (props) => {
  const others = omit(props, 'instance', 'instancePath', 'class');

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

  return (
    <div class={cn('gap-2 flex flex-col', props.class)} {...others}>
      <Switch>
        <Match
          when={
            instanceContentArray()?.length ? instanceContentArray() : undefined
          }
        >
          {(items) => (
            <>
              <ContentControls
                instanceId={props.instance.id}
                contentsCount={items().length}
                search={search()}
                onSearch={setSearch}
                onInstallContentClick={handleInstallContent}
                contentTypes={availableContent()}
                blockedReason={blockedReason()}
              />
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
