import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { cn } from '@/shared/utils';

const Label: Component<ComponentProps<'label'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <label
      class={cn(
        `
          text-sm font-medium
          data-disabled:text-muted-foreground
          leading-none
          peer-disabled:cursor-not-allowed peer-disabled:opacity-70
        `,
        props.class,
      )}
      {...others}
    />
  );
};

export { Label };
