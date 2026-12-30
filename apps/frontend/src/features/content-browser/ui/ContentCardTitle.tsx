import { Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, useIsOverflow } from '@/shared/ui-kit';

export type ContentCardTitleProps = {
  name: string;
  author?: string;
  href: string;
};

export const ContentCardTitle: Component<ContentCardTitleProps> = (props) => {
  const [{ t }] = useTranslation();
  const [isOverflowed, ref, updateOverflow] = useIsOverflow();

  return (
    <div class='gap-1.5 flex min-w-0 items-baseline'>
      {/* The link is stretched over the card, so its ring is drawn around the card too. */}
      <a
        href={props.href}
        class='
          after:inset-0 after:rounded-md after:absolute after:z-10
          focus-visible:after:ring-ring min-w-0
          focus-visible:outline-none focus-visible:after:ring-2
          focus-visible:after:ring-inset
        '
      >
        {/* Above the stretched link, or the tooltip would open over the whole card. */}
        <CombinedTooltip
          label={props.name}
          as='span'
          ref={ref}
          // Ahead of `pointerenter`, on which the tooltip would still be disabled.
          onPointerOver={updateOverflow}
          class='
            text-base/6 font-semibold text-foreground relative z-20 block
            truncate group-hover:underline
          '
          disableTooltip={!isOverflowed()}
        >
          {props.name}
        </CombinedTooltip>
      </a>
      <Show when={props.author}>
        {(author) => (
          <span class='text-sm text-muted-foreground max-w-2/5 shrink-0 truncate'>
            {t('content.byAuthor', { author: author() })}
          </span>
        )}
      </Show>
    </div>
  );
};
