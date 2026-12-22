import { createMemo, omit, Show } from 'solid-js';

import type { KobalteDomProps, Option } from '@/shared/ui-kit';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
} from '@/shared/ui-kit';

import { useSettingsEntryLabel } from './SettingsEntry';

export type SettingsSelectProps<T extends string> = Omit<
  KobalteDomProps<'div'>,
  'onChange' | 'aria-labelledby'
> & {
  /** Keep the array in a memo: a new one closes an open list. A value is never `''`. */
  options: Option<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
  disabled?: boolean;
  triggerClass?: string;
  /** The option that has a separator above it. */
  separatorBefore?: T;
  /** Names the trigger; the title of the settings entry by default. */
  'aria-labelledby'?: string;
};

/** A choice of one of a setting's values. Other attributes go to the root. */
export const SettingsSelect = <T extends string>(
  props: SettingsSelectProps<T>,
) => {
  const others = omit(
    props,
    'options',
    'value',
    'onChange',
    'triggerClass',
    'separatorBefore',
    'aria-labelledby',
  );

  const entryLabel = useSettingsEntryLabel();

  // Never `undefined`: Kobalte would then keep a selection of its own.
  const selected = createMemo(
    () => props.options.find((option) => option.value === props.value) ?? null,
  );

  // Kobalte also reports the value it is given back as a change, as on new options.
  const handleChange = (option: Option<T> | null) => {
    if (option && option.value !== props.value) {
      props.onChange(option.value);
    }
  };

  return (
    <Select<Option<T>>
      multiple={false}
      options={props.options}
      optionValue='value'
      optionTextValue='name'
      disallowEmptySelection
      value={selected()}
      onChange={handleChange}
      itemComponent={(itemProps) => (
        <>
          <Show when={itemProps.item.rawValue.value === props.separatorBefore}>
            <Separator class='my-1' />
          </Show>
          <SelectItem item={itemProps.item}>
            {itemProps.item.textValue}
          </SelectItem>
        </>
      )}
      {...others}
    >
      <SelectTrigger
        class={props.triggerClass}
        aria-labelledby={
          props['aria-labelledby'] ?? entryLabel['aria-labelledby']
        }
      >
        <SelectValue<Option<T>>>
          {(state) => state.selectedOption()?.name}
        </SelectValue>
      </SelectTrigger>
      <SelectContent />
    </Select>
  );
};
