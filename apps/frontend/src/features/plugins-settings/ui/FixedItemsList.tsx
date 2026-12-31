import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { For, omit } from 'solid-js';

import { cn } from '@/shared/utils';

import type { AllowedItemProps } from '../model/allowedItem';
import type { AccessMark } from '../model/unagreedAccess';

export type FixedItemsListProps<TValue> = ComponentProps<'ul'> & {
  item: Component<AllowedItemProps<TValue>>;
  items?: TValue[];
  markOf: (value: TValue) => AccessMark | undefined;
};

export const FixedItemsList = <TValue,>(props: FixedItemsListProps<TValue>) => {
  const others = omit(props, 'items', 'item', 'markOf', 'class');

  return (
    <ul
      class={cn('rounded-sm bg-sunken flex flex-col', props.class)}
      {...others}
    >
      <For each={props.items}>
        {(item) => (
          <li>
            <props.item value={item} mark={props.markOf(item)} />
          </li>
        )}
      </For>
    </ul>
  );
};
