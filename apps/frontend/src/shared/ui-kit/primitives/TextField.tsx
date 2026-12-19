import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { JSX, ValidComponent } from '@solidjs/web';
import type { VariantProps } from 'class-variance-authority';

import { Polymorphic } from '@kobalte/core/polymorphic';
import * as TextFieldPrimitive from '@kobalte/core/text-field';
import { cva } from 'class-variance-authority';
import { splitProps, Show } from 'solid-js';

import { cn } from '@/shared/utils';

type TextFieldRootProps<T extends ValidComponent = 'div'> =
  TextFieldPrimitive.TextFieldRootProps<T> & {
    class?: string | undefined;
  };

const TextField = TextFieldPrimitive.Root;

type TextFieldInputProps<T extends ValidComponent = 'input'> =
  TextFieldPrimitive.TextFieldInputProps<T> & {
    class?: string | undefined;
    type:
      | 'button'
      | 'checkbox'
      | 'color'
      | 'date'
      | 'datetime-local'
      | 'email'
      | 'file'
      | 'hidden'
      | 'image'
      | 'month'
      | 'number'
      | 'password'
      | 'radio'
      | 'range'
      | 'reset'
      | 'search'
      | 'submit'
      | 'tel'
      | 'text'
      | 'time'
      | 'url'
      | 'week';
  };

const TextFieldInput = <T extends ValidComponent = 'input'>(
  props: PolymorphicProps<T, TextFieldInputProps<T>>,
) => {
  const [local, others] = splitProps(props as TextFieldInputProps, [
    'type',
    'class',
  ]);
  return (
    <TextFieldPrimitive.Input
      type={local.type}
      class={cn(
        `
          h-9 rounded-md bg-card/card px-3 py-2 text-sm ring-offset-background
          file:text-sm file:font-medium
          placeholder:text-muted-foreground
          focus:bg-background/solid-active
          focus-visible:ring-ring
          enabled:read-only:text-muted-foreground
          enabled:read-only:focus:bg-card/card
          data-invalid:border-destructive
          flex w-full border
          file:border-0 file:bg-transparent
          focus-visible:ring-2 focus-visible:ring-offset-0
          focus-visible:outline-none
          disabled:cursor-not-allowed disabled:opacity-50
        `,
        local.class,
      )}
      autocomplete='off'
      {...others}
    />
  );
};

type TextFieldTextAreaProps<T extends ValidComponent = 'textarea'> =
  TextFieldPrimitive.TextFieldTextAreaProps<T> & { class?: string | undefined };

const TextFieldTextArea = <T extends ValidComponent = 'textarea'>(
  props: PolymorphicProps<T, TextFieldTextAreaProps<T>>,
) => {
  const [local, others] = splitProps(props as TextFieldTextAreaProps, [
    'class',
  ]);
  return (
    <TextFieldPrimitive.TextArea
      class={cn(
        `
          min-h-20 rounded-md bg-card/card px-3 py-2 text-sm
          ring-offset-background
          placeholder:text-muted-foreground
          focus:bg-background/solid-active
          focus-visible:ring-ring
          data-invalid:border-destructive
          flex w-full border
          focus-visible:ring-2 focus-visible:ring-offset-0
          focus-visible:outline-none
          disabled:cursor-not-allowed disabled:opacity-50
        `,
        local.class,
      )}
      {...others}
    />
  );
};

const labelVariants = cva(
  `
    text-sm font-medium leading-none
    peer-disabled:cursor-not-allowed peer-disabled:opacity-70
  `,
  {
    variants: {
      variant: {
        label: 'data-invalid:text-destructive',
        description: 'font-medium text-muted-foreground',
        error: 'text-destructive',
      },
    },
    defaultVariants: {
      variant: 'label',
    },
  },
);

type TextFieldLabelProps<T extends ValidComponent = 'label'> =
  TextFieldPrimitive.TextFieldLabelProps<T> &
    VariantProps<typeof labelVariants> & { class?: string | undefined };

const TextFieldLabel = <T extends ValidComponent = 'label'>(
  props: PolymorphicProps<T, TextFieldLabelProps<T>>,
) => {
  const [local, others] = splitProps(props as TextFieldLabelProps, [
    'variant',
    'class',
  ]);
  return (
    <TextFieldPrimitive.Label
      class={cn(labelVariants({ variant: local.variant }), local.class)}
      {...others}
    />
  );
};

type TextFieldDescriptionProps<T extends ValidComponent = 'div'> =
  TextFieldPrimitive.TextFieldDescriptionProps<T> & {
    class?: string | undefined;
  };

const TextFieldDescription = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, TextFieldDescriptionProps<T>>,
) => {
  const [local, others] = splitProps(props as TextFieldDescriptionProps, [
    'class',
  ]);
  return (
    <TextFieldPrimitive.Description
      class={cn(labelVariants({ variant: 'description' }), local.class)}
      {...others}
    />
  );
};

type TextFieldErrorMessageProps<T extends ValidComponent = 'div'> =
  TextFieldPrimitive.TextFieldErrorMessageProps<T> & {
    class?: string | undefined;
  };

const TextFieldErrorMessage = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, TextFieldErrorMessageProps<T>>,
) => {
  const [local, others] = splitProps(props as TextFieldErrorMessageProps, [
    'class',
  ]);
  return (
    <TextFieldPrimitive.ErrorMessage
      class={cn(labelVariants({ variant: 'error' }), local.class)}
      {...others}
    />
  );
};

type StandaloneTextFieldErrorMessageProps<T extends ValidComponent = 'div'> =
  TextFieldErrorMessageProps<T> & {
    showError?: boolean;
    children?: JSX.Element;
  };

export const StandaloneTextFieldErrorMessage = <
  T extends ValidComponent = 'div',
>(
  props: PolymorphicProps<T, StandaloneTextFieldErrorMessageProps<T>>,
) => {
  const [local, others] = splitProps(props, [
    'showError',
    'forceMount',
    'class',
    'as',
  ]);
  return (
    <Show when={(local.showError && props.children) || local.forceMount}>
      <Polymorphic
        as={local.as ?? 'div'}
        class={cn(labelVariants({ variant: 'error' }), local.class)}
        {...others}
      />
    </Show>
  );
};

export {
  TextField,
  TextFieldInput,
  TextFieldTextArea,
  TextFieldLabel,
  TextFieldDescription,
  TextFieldErrorMessage,
  labelVariants as textFieldLabelVariants,
};

export type {
  TextFieldRootProps,
  TextFieldInputProps,
  TextFieldLabelProps,
  TextFieldTextAreaProps,
  TextFieldDescriptionProps,
  TextFieldErrorMessageProps,
};
