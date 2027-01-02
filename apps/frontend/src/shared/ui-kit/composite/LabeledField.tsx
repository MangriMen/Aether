import type { ComponentProps, JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, omit } from 'solid-js';

import { cn } from '@/shared/utils';

import { textFieldLabelVariants } from '../primitives/TextField';
import { FieldLabel } from './FieldLabel';

export type FieldProps = ComponentProps<'div'> & {
  label?: string | JSX.Element;
};

export const LabeledField: Component<FieldProps> = (props) => {
  const others = omit(props, 'label', 'class', 'children');

  const labelElement = createMemo(() =>
    typeof props.label === 'string' ? (
      // As the label of a text field.
      <FieldLabel class={textFieldLabelVariants()}>{props.label}</FieldLabel>
    ) : (
      props.label
    ),
  );

  return (
    <div
      class={cn(
        'gap-1 flex flex-col',
        // A label of its own keeps the closer spacing.
        { 'gap-2': typeof props.label === 'string' },
        props.class,
      )}
      {...others}
    >
      {labelElement()}
      {props.children}
    </div>
  );
};
