import type { Component } from 'solid-js';

import type { ContentItem } from '@/features/content';

import { Image } from '@/shared/ui-kit';

import { ContentCardTags } from './ContentCardTags';
import { ContentCardTitle } from './ContentCardTitle';

export type ContentItemInfoProps = {
  item: ContentItem;
  href: string;
  misfit?: string;
};

export const ContentItemInfo: Component<ContentItemInfoProps> = (props) => (
  <>
    <Image
      data-flight='picture'
      class='size-20 rounded-md overflow-hidden'
      src={props.item.iconUrl || undefined}
    />
    <div class='flex min-w-0 flex-col'>
      <ContentCardTitle
        name={props.item.name}
        author={props.item.author}
        href={props.href}
      />
      <p class='text-sm text-muted-foreground mt-0.5 line-clamp-2 wrap-anywhere'>
        {props.item.description}
      </p>
      <ContentCardTags item={props.item} misfit={props.misfit} />
    </div>
  </>
);
