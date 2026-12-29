import type { Component } from 'solid-js';

import { Show } from 'solid-js';

import { CombinedSelect, SelectItem } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

type CommonProps = {
  /** What the filter is about: the name of the button and of its list. */
  title: string;
  options: string[];
  optionLabel: (value: string) => string;
  count: (value: string) => number;
  /** Fades the values that would leave nothing. */
  dimEmpty?: boolean;
};

type SeveralProps = CommonProps & {
  multiple: true;
  value: string[];
  onChange: (value: string[]) => void;
};

type OneProps = CommonProps & {
  multiple?: false;
  /** The value that stands for no filter, one of the options. */
  anyValue: string;
  value: string | null;
  onChange: (value: string | null) => void;
};

export type InstanceFilterSelectProps = SeveralProps | OneProps;

const TRIGGER_CLASS = 'w-auto max-w-44';

const ACTIVE_CLASS =
  'bg-selected shadow-[inset_0_-2px_0_var(--color-indicator)]';

const createItem =
  (
    props: CommonProps,
    isChosen: (value: string) => boolean,
  ): Component<{ item: { rawValue: string } }> =>
  (itemProps) => {
    const value = () => itemProps.item.rawValue;

    return (
      <SelectItem item={itemProps.item as never}>
        <span
          class={cn(
            'gap-4 flex items-center justify-between',
            props.dimEmpty &&
              props.count(value()) === 0 &&
              !isChosen(value()) &&
              'text-muted-foreground',
          )}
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
const SeveralSelect: Component<SeveralProps> = (props) => {
  const item = createItem(props, (value) => props.value.includes(value));

  const buttonText = () => {
    if (props.value.length > 1) {
      return `${props.title}: ${props.value.length}`;
    }

    const only = props.value[0];

    return only === undefined ? undefined : props.optionLabel(only);
  };

  return (
    <CombinedSelect<string, never>
      multiple
      options={props.options}
      optionTextValue={(value) => props.optionLabel(value)}
      itemComponent={item}
      value={props.value}
      onChange={(value) => props.onChange(value)}
      // Hidden from the name of the button, which says the title already.
      placeholder={<span aria-hidden='true'>{props.title}</span>}
      triggerLabel={props.title}
      triggerText={buttonText()}
      triggerClass={cn(TRIGGER_CLASS, props.value.length > 0 && ACTIVE_CLASS)}
    />
  );
};

const OneSelect: Component<OneProps> = (props) => {
  const item = createItem(
    props,
    (value) => (props.value ?? props.anyValue) === value,
  );

  return (
    <CombinedSelect<string, never>
      disallowEmptySelection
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
      triggerClass={cn(TRIGGER_CLASS, props.value !== null && ACTIVE_CLASS)}
    />
  );
};

/** One filter of the list of instances: each value with how many it would leave. */
export const InstanceFilterSelect: Component<InstanceFilterSelectProps> = (
  props,
) => (
  <Show when={props.multiple} fallback={<OneSelect {...(props as OneProps)} />}>
    <SeveralSelect {...(props as SeveralProps)} />
  </Show>
);
