import type { ComponentProps } from '@solidjs/web';

import { type Component, omit } from 'solid-js';

import { cn } from '@/shared/utils';

import { AllowedTruncatedText } from './AllowedTruncatedText';

export type AllowedPathComponentProps = ComponentProps<'div'> & {
  value?: string;
  icon?: Component;
  label?: string;
};

export const AllowedPathComponent: Component<AllowedPathComponentProps> = (
  props,
) => {
  const others = omit(props, 'value', 'icon', 'label', 'class');

  return (
    <div class={cn('gap-2 flex min-w-0 items-center', props.class)} {...others}>
      <span class='shrink-0'>{props.icon?.({})}</span>
      <AllowedTruncatedText
        class='grow'
        value={props.value}
        tooltipPrefix={props.label}
      />
    </div>
  );
};
