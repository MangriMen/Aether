import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { splitProps } from 'solid-js';

import { cn } from '@/shared/utils';

const Label: Component<ComponentProps<'label'>> = (props) => {
  const [local, others] = splitProps(props, ['class']);
  return (
    <label
      class={cn(
        `
          text-sm font-medium
          data-disabled:text-muted-foreground
          leading-none
          peer-disabled:cursor-not-allowed peer-disabled:opacity-70
        `,
        local.class,
      )}
      {...others}
    />
  );
};

export { Label };
