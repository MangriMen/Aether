import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';

import { type Accessor, Show, omit } from 'solid-js';

import { Checkbox, type CheckboxRootProps } from '@/shared/ui-kit';

import { createOverrideHandler } from '../lib/createOverrideHandler';

export type OverrideCheckboxProps<
  T extends ValidComponent = 'div',
  TEnabledValue = boolean,
  TDisabledValue = boolean,
> = CheckboxRootProps<T> & {
  enabledValue?: Accessor<TEnabledValue>;
  disabledValue?: Accessor<TDisabledValue>;
  onOverrideChange?: (value: TEnabledValue | TDisabledValue) => void;
};

export const OverrideCheckbox = <
  T extends ValidComponent = 'div',
  TEnabledValue = boolean,
  TDisabledValue = boolean,
>(
  props: PolymorphicProps<
    T,
    OverrideCheckboxProps<T, TEnabledValue, TDisabledValue>
  >,
) => {
  const others = omit(
    props,
    'enabledValue',
    'disabledValue',
    'onOverrideChange',
    'label',
    'onChange',
  );

  const handleOverrideChange = createOverrideHandler(
    () => props.enabledValue?.() ?? true,
    () => props.disabledValue?.() ?? false,
    // The `true`/`false` fallbacks stand in only when the value types are the default `boolean`.
    (value) =>
      props.onOverrideChange?.(value as TEnabledValue | TDisabledValue),
  );

  const handleChange = (isChecked: boolean) => {
    props.onChange?.(isChecked);
    handleOverrideChange(isChecked);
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
