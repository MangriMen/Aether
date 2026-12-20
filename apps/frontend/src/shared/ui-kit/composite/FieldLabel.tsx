import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { cn } from '@/shared/utils';

export type FieldLabelProps = ComponentProps<'span'>;

export const FieldLabel: Component<FieldLabelProps> = (props) => {
  const others = omit(props, 'class');

  return <span class={cn('font-medium', props.class)} {...others} />;
};
