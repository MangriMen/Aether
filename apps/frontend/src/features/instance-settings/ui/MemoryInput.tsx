import type { ComponentProps, ValidComponent } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, createSignal, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { CombinedTextField } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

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

  const sliderValue = createMemo(() => props.value ?? sliderDefaultValue());

  const controlledText = () => String(props.value ?? defaultValue());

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
    const text = input.value.trim();

    // `parseInt` would read "4G" as 4, so only a whole number is taken.
    if (/^\d+$/.test(text)) {
      props.onChange?.([Number(text)]);
    }

    // Rejected text, or a value the owner clamps to what it already had, would not
    // reset the derived value above and would stay in the field.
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
