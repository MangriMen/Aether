import type { Component } from 'solid-js';

import { CombinedSelect, SelectItem } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

type CommonProps = {
  /** What the filter is about: the name of the button and of its list. */
  title: string;
  options: string[];
  optionLabel: (value: string) => string;
  count: (value: string) => number;
};

export type SeveralFilterSelectProps = CommonProps & {
  value: string[];
  onChange: (value: string[]) => void;
};

export type OneFilterSelectProps = CommonProps & {
  /** The value that stands for no filter, one of the options. */
  anyValue: string;
  value: string | null;
  onChange: (value: string | null) => void;
};

// Wide enough for the longest value; a longer translation of it is cut.
const TRIGGER_CLASS = 'w-auto max-w-64';

const ACTIVE_CLASS = 'bg-selected';

const createItem =
  (
    props: CommonProps,
    isFaded: (value: string) => boolean,
  ): Component<{ item: { rawValue: string } }> =>
  (itemProps) => {
    const value = () => itemProps.item.rawValue;

    return (
      <SelectItem item={itemProps.item as never}>
        <span
          class={cn('gap-4 flex items-center justify-between', {
            'text-muted-foreground': isFaded(value()),
          })}
        >
          <span>{props.optionLabel(value())}</span>
          <span class='text-muted-foreground tabular-nums'>
            {props.count(value())}
          </span>
        </span>
      </SelectItem>
    );
  };

// The props of both are written out: a spread of a computed object closes an open list.

/** A filter of several values; one that would leave nothing is faded. */
export const SeveralFilterSelect: Component<SeveralFilterSelectProps> = (
  props,
) => {
  const item = createItem(
    props,
    (value) => props.count(value) === 0 && !props.value.includes(value),
  );

  return (
    <CombinedSelect<string, never>
      multiple
      options={props.options}
      optionTextValue={(value) => props.optionLabel(value)}
      itemComponent={item}
      value={props.value}
      onChange={(value) => props.onChange(value)}
      placeholder={props.title}
      triggerLabel={props.title}
      triggerClass={cn(TRIGGER_CLASS, {
        [ACTIVE_CLASS]: props.value.length > 0,
      })}
    />
  );
};

/** A filter of one value or none. */
export const OneFilterSelect: Component<OneFilterSelectProps> = (props) => {
  const item = createItem(props, () => false);

  return (
    <CombinedSelect<string, never>
      disallowEmptySelection
      // A letter on the closed button goes to the search, and must not change the filter.
      disallowTypeAhead
      options={props.options}
      optionTextValue={(value) => props.optionLabel(value)}
      itemComponent={item}
      value={props.value ?? props.anyValue}
      onChange={(value) =>
        props.onChange(value === props.anyValue ? null : value)
      }
      triggerLabel={props.title}
      triggerText={
        props.value === null ? props.title : props.optionLabel(props.value)
      }
      triggerClass={cn(TRIGGER_CLASS, {
        [ACTIVE_CLASS]: props.value !== null,
      })}
    />
  );
};
