import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import type { KobalteDomProps } from '@/shared/ui-kit';

import { IconButton } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type TitleBarButtonProps = KobalteDomProps<'div'>;

export const TitleBarButton: Component<TitleBarButtonProps> = (props) => {
  const others = omit(props, 'class');

  return (
    <IconButton
      class={cn(
        `
          size-10
          hover:text-primary-foreground
          min-w-max
        `,
        props.class,
      )}
      variant='ghost'
      {...others}
    />
  );
};
