import type { ComponentProps } from '@solidjs/web';

import { useNavigate } from '@solidjs/router';
import { createMemo, createSignal, type Component, omit } from 'solid-js';

import {
  ContentType,
  useInstanceContents,
  CONTENT_ROUTES,
} from '@/features/content';
import { type Instance } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { loadedData } from '@/shared/query';
import { DelayedShow } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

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
    const content = loadedData(instanceContent);

    return content ? Object.values(content) : undefined;
  });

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
      <DelayedShow
        when={
          instanceContentArray() !== undefined &&
          !!instanceContentArray()?.length &&
          instanceContentArray()
        }
        delay={20}
        fallback={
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
        }
      >
        {(items) => (
          <>
            <ContentControls
              instanceId={props.instance.id}
              contentsCount={items().length ?? 0}
              onSearch={setSearch}
              onInstallContentClick={handleInstallContent}
              contentTypes={availableContent()}
              isInstalling={isInstalling()}
            />
            <ContentTable
              data={items()}
              refetch={() => instanceContent.refetch()}
              searchQuery={search()}
              isLoading={instanceContent.isLoading}
              instanceId={props.instance.id}
              instancePath={props.instancePath}
            />
          </>
        )}
      </DelayedShow>
    </div>
  );
};
