import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import MdiDownloadIcon from '~icons/mdi/download';
import MdiOpenInNewIcon from '~icons/mdi/open-in-new';
import { createMemo, Show, omit } from 'solid-js';

import type { ContentItem } from '@/features/content';

import { useContentItemActions } from '@/features/content';
import { useTranslation } from '@/shared/i18n';
import {
  Button,
  CombinedTooltip,
  IconButton,
  Image,
  Skeleton,
} from '@/shared/ui-kit';
import { cn, createDelayedFlag } from '@/shared/utils';

export type ContentItemPageInfoProps = {
  item: ContentItem | undefined;
  contentPageHref?: string;
  isLoading?: boolean;
};

export const ContentItemPageInfo: Component<
  ComponentProps<'div'> & ContentItemPageInfoProps
> = (props) => {
  const others = omit(props, 'item', 'contentPageHref', 'isLoading', 'class');

  const [{ t }] = useTranslation();

  const { isInstalled, isInstalling, isPrefetching, requestInstall } =
    useContentItemActions(() => props.item);

  const itemIsLoading = createMemo(() => !props.item && !!props.isLoading);
  const showSkeleton = createDelayedFlag(itemIsLoading);

  // Holds the place of the text before it shows, so the header does not jump.
  const textSkeleton = () => (
    <Skeleton
      class={cn({ invisible: !showSkeleton() })}
      width={256}
      height={32}
    />
  );

  return (
    <div class={cn('gap-3 flex', props.class)} {...others}>
      <Image
        class='size-24 aspect-square'
        src={props.item?.iconUrl || undefined}
      />
      <div class='flex grow flex-col'>
        <div class='flex grow justify-between'>
          <div class='max-w-lg flex flex-col'>
            <h1 class='text-2xl font-bold text-foreground'>
              <Show when={!itemIsLoading()} fallback={textSkeleton()}>
                {props.item?.name}
              </Show>
            </h1>
            <span class='text-muted-foreground'>
              <Show when={!itemIsLoading()} fallback={textSkeleton()}>
                {props.item?.description}
              </Show>
            </span>
          </div>
          <div class='gap-2 flex'>
            <CombinedTooltip
              label={t('content.alreadyInstalled')}
              disableTooltip={!isInstalled()}
              as={Button}
              loading={itemIsLoading() || isPrefetching() || isInstalling()}
              disabled={isInstalled() || !props.item}
              onClick={requestInstall}
            >
              <MdiDownloadIcon />
              {t('common.install')}
            </CombinedTooltip>

            <CombinedTooltip
              label={t('content.openInBrowser')}
              as='div'
              class='size-min'
            >
              <IconButton
                variant='secondary'
                as='a'
                href={props.item?.url}
                target='_blank'
                rel='noreferrer'
                icon={MdiOpenInNewIcon}
                loading={itemIsLoading()}
              />
            </CombinedTooltip>
          </div>
        </div>
      </div>
    </div>
  );
};
