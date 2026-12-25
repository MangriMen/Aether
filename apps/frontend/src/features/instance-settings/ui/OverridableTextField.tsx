import { createMemo, Show, type Component } from 'solid-js';

import type { CombinedTextFieldProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { CombinedTextField } from '@/shared/ui-kit';

import { InheritanceLabel } from './InheritanceLabel';
import { OverrideCheckbox } from './OverrideCheckbox';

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
  const [{ t }] = useTranslation();

  const isInheritance = createMemo(
    () => props.overridable && !props.isOverridden,
  );

  return (
    <div class='gap-1 flex flex-col'>
      <InheritanceLabel
        label={props.label}
        inheritanceLabel={t('settings.usedFromDefaultSettings')}
        isInheritance={isInheritance()}
      />

      <Show when={props.overridable && props.isOverridden !== undefined}>
        <OverrideCheckbox
          class='mb-1'
          label={props.overrideLabel}
          checked={props.isOverridden}
          onOverrideChange={props.onOverrideChange}
        />
      </Show>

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
    </div>
  );
};
