import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, Show, omit } from 'solid-js';

import type { PartialBy } from '@/shared/utils';

import { cn } from '@/shared/utils';

import type {
  TextFieldInputProps,
  TextFieldLabelProps,
  TextFieldRootProps,
} from '../primitives/TextField';

import {
  TextField,
  TextFieldErrorMessage,
  TextFieldInput,
  TextFieldLabel,
} from '../primitives/TextField';

export type CombinedTextFieldProps = TextFieldRootProps & {
  label?: JSX.Element;
  errorMessage?: string;
  labelProps?: TextFieldLabelProps<'label'>;
  inputProps?: PartialBy<
    PolymorphicProps<'input', TextFieldInputProps<'input'>>,
    'type'
  >;
  leadingIcons?: JSX.Element;
  trailingIcons?: JSX.Element;
};

export const CombinedTextField: Component<CombinedTextFieldProps> = (props) => {
  const others = omit(
    props,
    'label',
    'errorMessage',
    'labelProps',
    'inputProps',
    'leadingIcons',
    'trailingIcons',
    'validationState',
    'class',
  );

  const resolvedValidationState = createMemo(
    () => props.validationState ?? (props.errorMessage ? 'invalid' : 'valid'),
  );

  return (
    <TextField
      class={cn('gap-2 flex flex-col', props.class)}
      validationState={resolvedValidationState()}
      {...others}
    >
      <Show when={props.label}>
        <TextFieldLabel {...props.labelProps}>{props.label}</TextFieldLabel>
      </Show>
      <div class='relative flex'>
        <div class='inset-y-0 left-0 absolute'>{props.leadingIcons}</div>
        <TextFieldInput type='text' {...props.inputProps} />
        <div class='inset-y-0 right-0 absolute'>{props.trailingIcons}</div>
      </div>
      <TextFieldErrorMessage>{props.errorMessage}</TextFieldErrorMessage>
    </TextField>
  );
};
