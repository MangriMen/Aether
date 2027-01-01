import type { Component } from 'solid-js';

import IconMdiSort from '~icons/mdi/sort';
import { For } from 'solid-js';

import { INSTANCE_VIEWS, type InstanceView } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import {
  CombinedTooltip,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroupLabel,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconButton,
  returnFocus,
  useAfterMenuClosed,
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
  /** Gets the chosen field alone. */
  onChange: (change: Partial<Arrangement>) => void;
  /** Whether the user has groups: they are offered as a way to group only then. */
  hasGroups: boolean;
  onNewGroup: () => void;
};

/** The order, the groups and the view of the list; it stays open, to choose several. */
export const InstanceArrangementMenu: Component<
  InstanceArrangementMenuProps
> = (props) => {
  const [{ t }] = useTranslation();

  // The dialog of a group waits for the menu to go, which would take its focus.
  const chosen = useAfterMenuClosed();

  // A menu that is not modal leaves the focus nowhere as it goes, and tells nobody.
  let trigger: HTMLButtonElement | undefined;
  const focusTrigger = () => trigger && returnFocus(trigger);

  // The button has the focus first: the dialog gives it back there.
  const openNewGroup = () => {
    focusTrigger();
    props.onNewGroup();
  };

  const startNewGroup = () => {
    chosen.defer(openNewGroup);
    chosen.onMenuClosed();
  };

  // With no group there is nothing to stand the instances in.
  const groupings = () =>
    GROUPINGS.filter(
      (grouping) =>
        grouping !== 'custom' ||
        props.hasGroups ||
        props.arrangement.grouping === 'custom',
    );

  return (
    // Not modal, as the filters beside it: the page scrolls, and the list follows its button.
    <DropdownMenu modal={false} placement='bottom-end'>
      {/* A function: both the trigger and the tooltip take `as`. */}
      <DropdownMenuTrigger
        as={(triggerProps: { ref?: unknown }) => (
          <CombinedTooltip
            {...triggerProps}
            // Beside the ref of the menu; spread, as the types know only the one of `as`.
            {...{
              ref: [
                triggerProps.ref,
                (element: HTMLButtonElement) => (trigger = element),
              ],
            }}
            label={t('home.arrange.title')}
            as={IconButton}
            variant='ghost'
            icon={IconMdiSort}
          />
        )}
      />
      {/* Later: an open menu takes the focus back. */}
      <DropdownMenuContent onEscapeKeyDown={() => setTimeout(focusTrigger)}>
        <DropdownMenuRadioGroup
          value={props.arrangement.order}
          onChange={(order) => props.onChange({ order: order as Order })}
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
          onChange={(grouping) =>
            props.onChange({ grouping: grouping as Grouping })
          }
        >
          <DropdownMenuGroupLabel>
            {t('home.arrange.groups.title')}
          </DropdownMenuGroupLabel>
          <For each={groupings()}>
            {(grouping) => (
              <DropdownMenuRadioItem value={grouping}>
                {t(`home.arrange.groups.${grouping}`)}
              </DropdownMenuRadioItem>
            )}
          </For>
        </DropdownMenuRadioGroup>
        {/* In line with the radio items above. */}
        <DropdownMenuItem class='pl-8' onSelect={startNewGroup}>
          {t('home.arrange.groups.new')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          value={props.arrangement.view}
          onChange={(view) => props.onChange({ view: view as InstanceView })}
        >
          <DropdownMenuGroupLabel>
            {t('home.arrange.view.title')}
          </DropdownMenuGroupLabel>
          <For each={INSTANCE_VIEWS}>
            {(view) => (
              <DropdownMenuRadioItem value={view}>
                {t(`home.arrange.view.${view}`)}
              </DropdownMenuRadioItem>
            )}
          </For>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
