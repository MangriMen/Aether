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

import { CONTENT_CARD_CLASS } from '../model/contentCardLayout';
import { ContentCardStats } from './ContentCardStats';
import { ContentItemInfo } from './ContentItemInfo';

export type ContentListItemProps = ComponentProps<'div'> & {
  item: ContentItem;
};

export const ContentListItem: Component<ContentListItemProps> = (props) => {
  const others = omit(props, 'item', 'class');

  const hrefParams = useContentHrefParams();

  const { isInstalled, isInstalling, isPrefetching, misfit, requestInstall } =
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
        CONTENT_CARD_CLASS,
        'group hover:from-secondary/hover hover:to-secondary/hover relative hover:bg-linear-to-b',
        props.class,
      )}
      data-flight-scope={props.item.id}
      {...others}
    >
      <ContentItemInfo
        item={props.item}
        href={contentPageHref()}
        misfit={misfit()}
      />
      <div class='flex flex-col items-end justify-between'>
        <ContentCardStats item={props.item} href={contentPageHref()} />
        {/* Above the link stretched over the card; the button takes no class of its own. */}
        <div class='relative z-20'>
          <ContentInstallButton
            isInstalling={isInstalling()}
            isInstalled={isInstalled()}
            isLoading={isPrefetching()}
            misfit={misfit()}
            onClick={handleInstall}
          />
        </div>
      </div>
    </div>
  );
};
