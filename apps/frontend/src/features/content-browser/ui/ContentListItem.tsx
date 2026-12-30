import type { ComponentProps } from '@solidjs/web';

import { createMemo, type Component, omit } from 'solid-js';

import {
  ContentInstallButton,
  type ContentItem,
  createContentPageHref,
  useContentHrefParams,
  useContentItemActions,
} from '@/features/content';
import { cn } from '@/shared/utils';

import { ContentItemInfo } from './ContentItemInfo';

export type ContentListItemProps = ComponentProps<'div'> & {
  item: ContentItem;
};

export const ContentListItem: Component<ContentListItemProps> = (props) => {
  const others = omit(props, 'item', 'class');

  const hrefParams = useContentHrefParams();

  const { isInstalled, isInstalling, isPrefetching, requestInstall } =
    useContentItemActions(() => props.item);

  const contentPageHref = createMemo(() =>
    createContentPageHref(props.item.id, hrefParams()),
  );

  const handleInstall = (e: MouseEvent) => {
    e.stopPropagation();
    void requestInstall();
  };

  return (
    <div
      class={cn(
        'group gap-2 rounded-md bg-card/card hover:bg-card/hover p-3 relative flex border',
        props.class,
      )}
      {...others}
    >
      {/* The link is stretched over the card, so its ring is drawn around the card too. */}
      <a
        href={contentPageHref()}
        class='
          after:inset-0 after:rounded-md after:absolute after:z-10
          focus-visible:after:ring-ring focus-visible:outline-none
          focus-visible:after:ring-2 focus-visible:after:ring-inset
        '
      >
        <ContentItemInfo item={props.item} />
      </a>
      <div
        class='
        relative z-20 mt-auto ml-auto flex size-max flex-col justify-end
      '
      >
        <ContentInstallButton
          isInstalling={isInstalling()}
          isInstalled={isInstalled()}
          isLoading={isPrefetching()}
          onClick={handleInstall}
        />
      </div>
    </div>
  );
};
