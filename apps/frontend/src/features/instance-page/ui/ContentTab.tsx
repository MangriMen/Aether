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

import {
  ContentType,
  useInstanceContents,
  CONTENT_ROUTES,
} from '@/features/content';
import { type Instance } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { LoadError, SkeletonList } from '@/shared/ui-kit';
import { cn, createDelayedFlag } from '@/shared/utils';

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

  const isInstalling = createMemo(
    () => props.instance.installStage !== 'installed',
  );

  const instanceContent = useInstanceContents(() => props.instance.id);
  const instanceContentArray = createMemo(() => {
    const content = instanceContent.data();

    return content ? Object.values(content) : undefined;
  });
  const showSkeleton = createDelayedFlag(instanceContent.isLoading);

  const [search, setSearch] = createSignal<string | undefined>();

  const handleInstallContent = () => {
    const searchParams = new URLSearchParams({
      instance: props.instance.id,
    });

    return navigate(`${CONTENT_ROUTES.CONTENT}?${searchParams.toString()}`);
  };

  const availableContent = createMemo(() => {
    if (!props.instance) {
      return [];
    } else if (props.instance.loader == 'vanilla') {
      return [ContentType.ResourcePack, ContentType.DataPack];
    } else {
      return undefined;
    }
  });

  return (
    <div class={cn('gap-4 p-1 flex flex-col', props.class)} {...others}>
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
                onSearch={setSearch}
                onInstallContentClick={handleInstallContent}
                contentTypes={availableContent()}
                isInstalling={isInstalling()}
              />
              <ContentTable
                data={items()}
                refetch={() => void instanceContent.query.refetch()}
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
              disabled={isInstalling()}
            />
          </div>
        </Match>
        <Match when={instanceContent.error() !== null}>
          <LoadError
            message={t('common.loadFailed')}
            retryLabel={t('common.retry')}
            onRetry={() => void instanceContent.query.refetch()}
          />
        </Match>
        <Match when={showSkeleton()}>
          <SkeletonList itemsCount={5} height={48} radius={6} />
        </Match>
      </Switch>
    </div>
  );
};
