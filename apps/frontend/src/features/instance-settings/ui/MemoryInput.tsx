import type { ComponentProps, ValidComponent } from '@solidjs/web';
import type { Component } from 'solid-js';

import {
  createEffect,
  createMemo,
  createSignal,
  mergeProps,
  splitProps,
} from 'solid-js';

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
  const [local, memorySliderProps, others] = splitProps(
    props,
    ['minValue', 'maxValue', 'defaultValue', 'value', 'disabled', 'class'],
    ['warningValue', 'onChange'],
  );
  const [{ t }] = useTranslation();
  const merged = mergeProps(DEFAULT_PROPS, local);

  const minValue = createMemo(() =>
    Math.max(merged.minValue, DEFAULT_PROPS.minValue),
  );
  const maxValue = createMemo(() => merged.maxValue);
  const defaultValue = createMemo(() => merged.defaultValue?.[0] ?? minValue());

  const sliderDefaultValue = createMemo(() => [defaultValue()]);

  const sliderValue = createMemo(() =>
    isNil(merged.value) ? sliderDefaultValue() : merged.value,
  );

  const [textFieldValue, setTextFieldValue] = createSignal('0');

  const textFieldDefaultValue = createMemo(() => String(defaultValue()));

  const controlledText = () =>
    isNil(merged.value) ? textFieldDefaultValue() : String(merged.value);

  createEffect(() => {
    setTextFieldValue(controlledText());
  });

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

    memorySliderProps.onChange?.([value]);
    // The owner may clamp the value to what it already had, which would not re-run the
    // effect above and would leave the rejected text in the field.
    setTextFieldValue(controlledText());
  };

  return (
    <div class={cn('gap-4 flex items-start', merged.class)} {...others}>
      <MemorySlider
        disabled={merged.disabled}
        minValue={minValue()}
        maxValue={maxValue()}
        value={sliderValue()}
        {...memorySliderProps}
      />
      <CombinedTextField
        class='w-[9ch]'
        disabled={merged.disabled}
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
