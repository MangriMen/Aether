import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, Show, omit } from 'solid-js';

import {
  ContentDependencyPreview,
  type ContentItem,
  useContentItemActions,
} from '@/features/content';
import { Image, Skeleton } from '@/shared/ui-kit';
import { cn, createDelayedFlag } from '@/shared/utils';

import { ContentItemPageActions } from './ContentItemPageActions';

export type ContentItemPageInfoProps = {
  item: ContentItem | undefined;
  isLoading?: boolean;
  /** For a screen with buttons of its own: two installs are confusing. */
  hideActions?: boolean;
  /** Above a list: in a low window the header gives its height to it. */
  isCompact?: boolean;
  /** The id in the address: what flies from its card in the catalog and back. */
  contentId?: string;
  /** The icon the catalog has shown, until the item itself is read. */
  listedIconUrl?: string;
};

export const ContentItemPageInfo: Component<
  ComponentProps<'div'> & ContentItemPageInfoProps
> = (props) => {
  const others = omit(
    props,
    'item',
    'isLoading',
    'hideActions',
    'isCompact',
    'contentId',
    'listedIconUrl',
    'class',
  );

  // Here and not with the buttons: an install still being checked takes their
  // disposal for leaving the page and drops its dialog.
  const actions = useContentItemActions(() => props.item);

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
    <div
      class={cn('max-w-6xl gap-3 flex', props.class)}
      data-flight-scope={props.contentId}
      {...others}
    >
      <Image
        data-flight='picture'
        class={cn('aspect-square shrink-0', {
          'size-24': !props.isCompact,
          'size-14 [@media(min-height:600px)]:size-24': props.isCompact,
        })}
        src={(props.item?.iconUrl ?? props.listedIconUrl) || undefined}
      />
      <div class='min-w-0 gap-3 flex grow justify-between'>
        <div class='min-w-0 max-w-lg flex flex-col wrap-anywhere'>
          <h1
            class={cn('font-bold text-foreground', {
              'text-2xl': !props.isCompact,
              'text-lg [@media(min-height:600px)]:text-2xl': props.isCompact,
            })}
          >
            <Show when={!itemIsLoading()} fallback={textSkeleton()}>
              {props.item?.name}
            </Show>
          </h1>
          <span
            class={cn('text-muted-foreground', {
              'line-clamp-1 [@media(min-height:600px)]:line-clamp-none':
                props.isCompact,
            })}
          >
            <Show when={!itemIsLoading()} fallback={textSkeleton()}>
              {props.item?.description}
            </Show>
          </span>
          <Show when={!props.hideActions}>
            <ContentDependencyPreview
              class='mt-2'
              item={props.item}
              isHidden={
                actions.isInstalled() ||
                actions.isInstalling() ||
                Boolean(actions.misfit())
              }
            />
          </Show>
        </div>
        <Show when={!props.hideActions}>
          <ContentItemPageActions
            item={props.item}
            isLoading={itemIsLoading()}
            actions={actions}
          />
        </Show>
      </div>
    </div>
  );
};
