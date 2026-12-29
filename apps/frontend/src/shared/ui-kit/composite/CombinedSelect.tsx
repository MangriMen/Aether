import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { SelectValueOptions } from '@kobalte/core/select';
import type { JSX, ValidComponent } from '@solidjs/web';
import type { Component } from 'solid-js';

import { Show, omit } from 'solid-js';

import { cn, isNil, type PartialBy } from '@/shared/utils';

import type { CollectionNode } from '../model/collection';
import type { SelectRootProps } from '../primitives/Select';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../primitives/Select';

// Over each member of the union apart: a plain `Omit` would lose which `value` and `onChange`
// go with `multiple`.
type OptionalItemComponent<Props> = Props extends { itemComponent?: unknown }
  ? PartialBy<Props, 'itemComponent'>
  : never;

export type CombinedSelectProps<
  Option,
  OptGroup,
  T extends ValidComponent = 'div',
> = OptionalItemComponent<
  PolymorphicProps<T, SelectRootProps<Option, OptGroup, T>>
> & {
  selectValueComponent?: JSX.Element | Component<SelectValueOptions<Option>>;
  /** The class of the button; `class` goes to the block around it. */
  triggerClass?: string;
  /** Names the button and the list; the chosen value is read after it. */
  triggerLabel?: string;
  /** Shown on the button in place of the chosen value. */
  triggerText?: string;
};

type SelectValueState<Option> = Parameters<
  Extract<SelectValueOptions<Option>['children'], (...args: never[]) => unknown>
>[0];

const DefaultItem = <Option,>(props: { item: CollectionNode<Option> }) => (
  <SelectItem item={props.item}>{props.item.textValue}</SelectItem>
);

export const CombinedSelect = <
  Option,
  OptGroup,
  T extends ValidComponent = 'div',
>(
  props: CombinedSelectProps<Option, OptGroup, T>,
) => {
  const others = omit(
    props,
    'itemComponent',
    'class',
    'children',
    'triggerClass',
    'triggerLabel',
    'triggerText',
  );

  const getSelectedValue = (state: SelectValueState<Option>): string | null => {
    const selected = state.selectedOption();

    if (isNil(selected)) {
      return null;
    }

    // Named by hand: TypeScript cannot call it over the union of single and multiple
    const optionTextValue = props.optionTextValue as
      | PropertyKey
      | ((option: Option) => string)
      | undefined;

    if (typeof optionTextValue === 'function') {
      return optionTextValue(selected);
    }

    if (
      (typeof optionTextValue === 'string' ||
        typeof optionTextValue === 'number') &&
      typeof selected === 'object'
    ) {
      const text = (selected as Record<PropertyKey, unknown>)[optionTextValue];

      return isNil(text) ? null : String(text);
    }

    if (
      typeof selected === 'string' ||
      typeof selected === 'number' ||
      typeof selected === 'boolean'
    ) {
      return String(selected);
    }

    return null;
  };

  // The words of the name of the button, shown on it again, would be read twice.
  const onceInName = <Content,>(content: Content) =>
    props.triggerLabel && content === props.triggerLabel ? (
      <span aria-hidden='true'>{props.triggerLabel}</span>
    ) : (
      content
    );

  return (
    // Explicit type arguments: inferring them from the spread props runs too deep.
    <Select<Option, OptGroup, T>
      class={props.class}
      itemComponent={props.itemComponent ?? DefaultItem<Option>}
      {...others}
      placeholder={onceInName(props.placeholder)}
    >
      <Show
        when={props.children}
        fallback={
          <SelectTrigger
            class={cn('gap-1.5 whitespace-nowrap', props.triggerClass)}
            aria-label={props.triggerLabel}
          >
            <SelectValue<Option> class='min-w-0 truncate'>
              {(state) => (
                <Show
                  when={props.triggerText}
                  fallback={
                    <Show
                      when={state.selectedOptions().length > 1}
                      fallback={getSelectedValue(state)}
                    >
                      {/* Several do not fit in the button: what they are, and how many */}
                      {[props.placeholder, state.selectedOptions().length]
                        .filter(Boolean)
                        .join(': ')}
                    </Show>
                  }
                >
                  {onceInName(props.triggerText)}
                </Show>
              )}
            </SelectValue>
          </SelectTrigger>
        }
      >
        {(content) => <>{content()}</>}
      </Show>
      <SelectContent />
    </Select>
  );
};
