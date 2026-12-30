import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';

import { Show, omit } from 'solid-js';

import { Checkbox, type CheckboxRootProps } from '@/shared/ui-kit';

export type OverrideCheckboxProps<T extends ValidComponent = 'div'> =
  CheckboxRootProps<T> & {
    onOverrideChange?: (value: boolean) => void;
  };

export const OverrideCheckbox = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, OverrideCheckboxProps<T>>,
) => {
  const others = omit(props, 'onOverrideChange', 'label', 'onChange');

  const handleChange = (isChecked: boolean) => {
    props.onChange?.(isChecked);
    props.onOverrideChange?.(isChecked);
  };

  return (
    <Checkbox
      label={
        <Show when={typeof props.label === 'string'} fallback={props.label}>
          <span class='text-muted-foreground'>{props.label}</span>
        </Show>
      }
      onChange={handleChange}
      {...(others as PolymorphicProps<T, CheckboxRootProps<T>>)}
    />
  );
};
