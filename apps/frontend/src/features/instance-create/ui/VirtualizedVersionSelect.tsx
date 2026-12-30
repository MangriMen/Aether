import type { JSX } from '@solidjs/web';

import { omit } from 'solid-js';

import type { SelectRootProps } from '@/shared/ui-kit';

import {
  Select,
  SelectContent,
  SelectErrorMessage,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type VirtualizedVersionSelectProps<Option extends { id: string }> =
  SelectRootProps<Option, never, 'div'> & {
    multiple?: false;
    errorMessage?: string;
    /** What an option of the list shows; its id by default. */
    optionContent?: (version: Option) => JSX.Element;
    /** The words of an option: in the closed select and for typing ahead. */
    optionText?: (version: Option) => string;
    /** Stays at the top of the open list. */
    header?: () => JSX.Element;
  };

/** A choice of one version out of a long list. */
export const VirtualizedVersionSelect = <T extends { id: string }>(
  props: VirtualizedVersionSelectProps<T>,
) => {
  const others = omit(
    props,
    'value',
    'errorMessage',
    'optionContent',
    'optionText',
    'header',
    'class',
  );

  const textOf = (version: T) => props.optionText?.(version) ?? version.id;

  return (
    <Select
      class={cn('gap-2 flex w-full flex-col', props.class)}
      virtualized
      // `undefined` would leave the selection to the select itself.
      value={props.value ?? null}
      validationState={props.errorMessage ? 'invalid' : 'valid'}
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
        class={cn('h-42.5', { 'h-52': !!props.header })}
        header={props.header}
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
      <SelectErrorMessage>{props.errorMessage}</SelectErrorMessage>
    </Select>
  );
};
