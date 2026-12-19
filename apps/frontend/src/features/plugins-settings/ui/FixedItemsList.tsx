import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { For, splitProps } from 'solid-js';

import { cn } from '@/shared/utils';

import type { AllowedItemProps } from '../model/allowedItem';

export type FixedItemsListProps<TValue, TError> = ComponentProps<'ul'> & {
  item: Component<AllowedItemProps<TValue, TError>>;
  items?: TValue[];
};

export const FixedItemsList = <TValue, TError>(
  props: FixedItemsListProps<TValue, TError>,
) => {
  const [local, others] = splitProps(props, ['items', 'item', 'class']);

  return (
    <ul
      class={cn('rounded-sm bg-black/20 flex flex-col', local.class)}
      {...others}
    >
      <For each={local.items}>
        {(item) => (
          <li>
            <local.item value={item} />
          </li>
        )}
      </For>
    </ul>
  );
};
