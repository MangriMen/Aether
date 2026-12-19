import type { ComponentProps, JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, splitProps } from 'solid-js';

import { cn } from '@/shared/utils';

import { FieldLabel } from './FieldLabel';

export type FieldProps = ComponentProps<'div'> & {
  label?: string | JSX.Element;
};

export const LabeledField: Component<FieldProps> = (props) => {
  const [local, others] = splitProps(props, ['label', 'class', 'children']);

  const labelElement = createMemo(() =>
    typeof local.label === 'string' ? (
      <FieldLabel>{local.label}</FieldLabel>
    ) : (
      local.label
    ),
  );

  return (
    <div class={cn('gap-1 flex flex-col', local.class)} {...others}>
      {labelElement()}
      {local.children}
    </div>
  );
};
