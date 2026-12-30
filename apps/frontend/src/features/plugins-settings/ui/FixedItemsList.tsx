import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { For, omit } from 'solid-js';

import { cn } from '@/shared/utils';

import type { AllowedItemProps } from '../model/allowedItem';

export type FixedItemsListProps<TValue> = ComponentProps<'ul'> & {
  item: Component<AllowedItemProps<TValue>>;
  items?: TValue[];
};

export const FixedItemsList = <TValue,>(props: FixedItemsListProps<TValue>) => {
  const others = omit(props, 'items', 'item', 'class');

  return (
    <ul
      class={cn('rounded-sm bg-sunken flex flex-col', props.class)}
      {...others}
    >
      <For each={props.items}>
        {(item) => (
          <li>
            <props.item value={item} />
          </li>
        )}
      </For>
    </ul>
  );
};
