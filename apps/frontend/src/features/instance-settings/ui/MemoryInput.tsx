import type { ComponentProps, ValidComponent } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, createSignal, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { CombinedTextField } from '@/shared/ui-kit';
import { cn, isNil } from '@/shared/utils';

import type { MemorySliderProps } from './MemorySlider';

import { MemorySlider } from './MemorySlider';

type MemoryInputBaseProps<T extends ValidComponent = 'div'> = Omit<
  ComponentProps<T>,
  'onChange'
>;
type MemorySliderInheritedProps<T extends ValidComponent = 'div'> = Pick<
  MemorySliderProps<T>,
  | 'minValue'
  | 'maxValue'
  | 'value'
  | 'defaultValue'
  | 'onChange'
  | 'warningValue'
  | 'disabled'
>;

export type MemoryInputProps<T extends ValidComponent = 'div'> =
  MemoryInputBaseProps<T> & MemorySliderInheritedProps<T>;

const DEFAULT_PROPS = {
  minValue: 0,
  maxValue: 100,
} as const;

export const MemoryInput: Component<MemoryInputProps> = (props) => {
  const others = omit(
    props,
    'minValue',
    'maxValue',
    'defaultValue',
    'value',
    'disabled',
    'class',
    'warningValue',
    'onChange',
  );
  const [{ t }] = useTranslation();

  const minValue = createMemo(() =>
    Math.max(props.minValue ?? DEFAULT_PROPS.minValue, DEFAULT_PROPS.minValue),
  );
  const maxValue = createMemo(() => props.maxValue ?? DEFAULT_PROPS.maxValue);
  const defaultValue = createMemo(() => props.defaultValue?.[0] ?? minValue());

  const sliderDefaultValue = createMemo(() => [defaultValue()]);

  const sliderValue = createMemo(() =>
    isNil(props.value) ? sliderDefaultValue() : props.value,
  );

  const textFieldDefaultValue = createMemo(() => String(defaultValue()));

  const controlledText = () =>
    isNil(props.value) ? textFieldDefaultValue() : String(props.value);

  // Resets to the controlled text whenever it changes; typing overwrites it in between.
  const [textFieldValue, setTextFieldValue] = createSignal(() =>
    controlledText(),
  );

  const handleChangeTextField = (e: Event) => {
    if (
      e.type === 'keypress' &&
      e instanceof KeyboardEvent &&
      e.key !== 'Enter'
    ) {
      return;
    }

    const input = e.target as HTMLInputElement;
    const value = Number.parseInt(input.value);

    if (Number.isNaN(value)) {
      return;
    }

    props.onChange?.([value]);
    // The owner may clamp the value to what it already had, which would not reset the
    // derived value above and would leave the rejected text in the field.
    setTextFieldValue(controlledText());
  };

  return (
    <div class={cn('gap-4 flex items-start', props.class)} {...others}>
      <MemorySlider
        disabled={props.disabled}
        minValue={minValue()}
        maxValue={maxValue()}
        value={sliderValue()}
        warningValue={props.warningValue}
        onChange={props.onChange}
      />
      <CombinedTextField
        class='w-[9ch]'
        disabled={props.disabled}
        value={textFieldValue()}
        onChange={setTextFieldValue}
        inputProps={{
          type: 'text',
          'aria-label': t('instanceSettings.memoryAllocation'),
          onBlur: handleChangeTextField,
          onKeyPress: handleChangeTextField,
        }}
      />
    </div>
  );
};
