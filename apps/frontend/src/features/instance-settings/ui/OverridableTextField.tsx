import { createMemo, type Component } from 'solid-js';

import type { CombinedTextFieldProps } from '@/shared/ui-kit';

import { CombinedTextField } from '@/shared/ui-kit';

import { OverridableEntry } from './OverridableEntry';

export type OverridableTextFieldProps = {
  label: string | undefined;
  overrideLabel: string | undefined;
  placeholder: string | undefined;
  value: string | null | undefined;
  errorMessage?: string;
  inputProps?: CombinedTextFieldProps['inputProps'];
  overridable?: boolean;
  onOverrideChange?: (value: boolean) => void;
  isOverridden?: boolean;
};

export const OverridableTextField: Component<OverridableTextFieldProps> = (
  props,
) => {
  const isInheritance = createMemo(
    () => props.overridable && !props.isOverridden,
  );

  return (
    <OverridableEntry
      title={props.label}
      overridable={props.overridable}
      isInheritance={isInheritance()}
      overrideLabel={props.overrideLabel}
      isOverridden={props.isOverridden}
      onOverrideChange={props.onOverrideChange}
    >
      <CombinedTextField
        disabled={isInheritance()}
        value={props.value ?? ''}
        errorMessage={props.errorMessage}
        inputProps={{
          type: 'text',
          'aria-label': props.label,
          placeholder: props.placeholder,
          ...props.inputProps,
        }}
      />
    </OverridableEntry>
  );
};
