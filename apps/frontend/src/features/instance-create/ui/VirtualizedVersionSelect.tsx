import type { JSX } from '@solidjs/web';

import { omit } from 'solid-js';

import type { SelectRootProps } from '@/shared/ui-kit';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type VirtualizedVersionSelectProps<Option extends { id: string }> =
  SelectRootProps<Option, never, 'div'> & {
    multiple?: false;
    /** What an option of the list shows; its id by default. */
    optionContent?: (version: Option) => JSX.Element;
    /** The words of an option: in the closed select and for typing ahead. */
    optionText?: (version: Option) => string;
  };

/** A choice of one version out of a long list. */
export const VirtualizedVersionSelect = <T extends { id: string }>(
  props: VirtualizedVersionSelectProps<T>,
) => {
  const others = omit(props, 'value', 'optionContent', 'optionText', 'class');

  const textOf = (version: T) => props.optionText?.(version) ?? version.id;

  return (
    <Select
      class={cn('gap-2 flex w-full flex-col', props.class)}
      virtualized
      // `undefined` would leave the selection to the select itself.
      value={props.value ?? null}
      optionValue='id'
      optionTextValue={textOf}
      {...others}
    >
      <SelectTrigger>
        <SelectValue<T>>
          {(state) => {
            const selected = state.selectedOption();

            return selected && textOf(selected);
          }}
        </SelectValue>
      </SelectTrigger>
      <SelectContent
        class='h-42.5'
        virtualized
        options={others.options}
        optionValue='id'
        itemComponent={(itemProps) => (
          <SelectItem item={itemProps.item} style={itemProps.style}>
            {props.optionContent?.(itemProps.item.rawValue) ??
              itemProps.item.textValue}
          </SelectItem>
        )}
      />
    </Select>
  );
};
