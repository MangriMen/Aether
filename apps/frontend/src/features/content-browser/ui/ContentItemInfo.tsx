import type { ComponentProps } from '@solidjs/web';

import { Show, type Component, omit } from 'solid-js';

import type { ContentItem } from '@/features/content';

import { useTranslation } from '@/shared/i18n';
import { Image } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type ContentItemInfoProps = {
  item: ContentItem;
};

export const ContentItemInfo: Component<
  ComponentProps<'div'> & ContentItemInfoProps
> = (props) => {
  const others = omit(props, 'item', 'class');

  const [{ t }] = useTranslation();

  return (
    <div class={cn('gap-3 flex', props.class)} {...others}>
      <Image
        class='
          size-24 min-h-24 min-w-24 rounded-md aspect-square overflow-hidden
        '
        src={props.item.iconUrl || undefined}
      />
      <div class='flex flex-col'>
        <span class='text-lg font-bold text-foreground'>
          <span class='group-hover:underline'>{props.item.name}</span>
          &#32;
          <Show when={props.item.author}>
            {(author) => (
              <span class='text-base font-semibold text-muted-foreground'>
                {t('content.byAuthor', { author: author() })}
              </span>
            )}
          </Show>
        </span>
        <span class='text-muted-foreground'>{props.item.description}</span>
      </div>
    </div>
  );
};
