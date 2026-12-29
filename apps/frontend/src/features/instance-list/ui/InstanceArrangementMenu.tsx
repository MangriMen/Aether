import type { Component } from 'solid-js';

import IconMdiSort from '~icons/mdi/sort';
import { For } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import {
  CombinedTooltip,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroupLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconButton,
} from '@/shared/ui-kit';

import {
  GROUPINGS,
  ORDERS,
  type Arrangement,
  type Grouping,
  type Order,
} from '../model/instanceOrder';

export type InstanceArrangementMenuProps = {
  arrangement: Arrangement;
  onChange: (arrangement: Arrangement) => void;
};

/** The order and the groups of the list; it stays open, to choose both. */
export const InstanceArrangementMenu: Component<
  InstanceArrangementMenuProps
> = (props) => {
  const [{ t }] = useTranslation();

  const change = (change: Partial<Arrangement>) => {
    props.onChange({ ...props.arrangement, ...change });
  };

  return (
    <DropdownMenu placement='bottom-end'>
      {/* A function: both the trigger and the tooltip take `as`. */}
      <DropdownMenuTrigger
        as={(triggerProps: object) => (
          <CombinedTooltip
            {...triggerProps}
            label={t('home.arrange.title')}
            as={IconButton}
            variant='ghost'
            icon={IconMdiSort}
          />
        )}
      />
      <DropdownMenuContent class='max-h-(--kb-popper-content-available-height) overflow-y-auto'>
        <DropdownMenuRadioGroup
          value={props.arrangement.order}
          onChange={(order) => change({ order: order as Order })}
        >
          <DropdownMenuGroupLabel>
            {t('home.arrange.order.title')}
          </DropdownMenuGroupLabel>
          <For each={ORDERS}>
            {(order) => (
              <DropdownMenuRadioItem value={order}>
                {t(`home.arrange.order.${order}`)}
              </DropdownMenuRadioItem>
            )}
          </For>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          value={props.arrangement.grouping}
          onChange={(grouping) => change({ grouping: grouping as Grouping })}
        >
          <DropdownMenuGroupLabel>
            {t('home.arrange.groups.title')}
          </DropdownMenuGroupLabel>
          <For each={GROUPINGS}>
            {(grouping) => (
              <DropdownMenuRadioItem value={grouping}>
                {t(`home.arrange.groups.${grouping}`)}
              </DropdownMenuRadioItem>
            )}
          </For>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
