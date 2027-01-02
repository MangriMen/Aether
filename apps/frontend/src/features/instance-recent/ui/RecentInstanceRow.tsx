import type { Component } from 'solid-js';

import { useNavigate } from '@solidjs/router';
import { Show } from 'solid-js';

import {
  INSTANCE_ROUTES,
  InstanceActionButton,
  InstanceMenu,
  type Instance,
} from '@/features/instance';
import {
  ContextMenuTrigger,
  HoverCard,
  HoverCardTrigger,
  IconButton,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useRecentInstanceCard } from '../lib/useRecentInstanceCard';
import { useRecentInstanceState } from '../lib/useRecentInstanceState';
import { RecentInstanceCard } from './RecentInstanceCard';
import { RecentInstanceIcon } from './RecentInstanceIcon';

export type RecentInstanceRowProps = {
  instance: Instance;
  /** How far its install is, 0 to 1; `null` when nothing counts it. */
  installFraction: number | null;
  /** The names are written: there is no card, and the play button is in the row. */
  isExpanded: boolean;
  /** Its page is the one shown. */
  isCurrent: boolean;
  /** An instance was picked. */
  onSelect: () => void;
  isCardOpen: boolean;
  /** A card of some instance is on the screen. */
  isAnyCardOpen: boolean;
  onCardOpenChange: (isOpen: boolean) => void;
  isMenuOpen: boolean;
  onMenuOpenChange: (isOpen: boolean) => void;
  onDialogOpenChange: (isOpen: boolean) => void;
  class?: string;
  currentClass?: string;
};

export const RecentInstanceRow: Component<RecentInstanceRowProps> = (props) => {
  const navigate = useNavigate();
  const { state, installPercent, stateText, label } =
    useRecentInstanceState(props);
  const card = useRecentInstanceCard(props);

  const handleClick = () => {
    card.handlePress();
    void navigate(INSTANCE_ROUTES.INSTANCE(props.instance.id));
    props.onSelect();
  };

  return (
    <div
      ref={card.setRow}
      data-flight-scope={props.instance.id}
      class='group relative'
    >
      <InstanceMenu
        instance={props.instance}
        onOpenChange={props.onMenuOpenChange}
        onRemoveDialogOpenChange={props.onDialogOpenChange}
        // Over its own page the settings leave that page where it is.
        settingsHref={
          props.isCurrent
            ? INSTANCE_ROUTES.INSTANCE_SETTINGS(props.instance.id)
            : undefined
        }
      >
        <HoverCard
          open={card.isOpen()}
          onOpenChange={card.handleOpenChange}
          openDelay={card.openDelay()}
          closeDelay={card.closeDelay}
          placement='right'
          gutter={12}
        >
          <HoverCardTrigger
            // Only handed on: what the card puts on its trigger.
            as={(triggerProps: object) => (
              <ContextMenuTrigger
                as={IconButton}
                {...triggerProps}
                variant='ghost'
                size='lg'
                class={cn(
                  props.class,
                  // The picture is larger than the icons of the other rows: it keeps their
                  // middle, and the name stays in line with theirs.
                  'p-1 gap-2',
                  {
                    'group-hover:pr-10 group-focus-within:pr-10':
                      props.isExpanded,
                  },
                  // eslint-disable-next-line no-restricted-syntax -- the caller's class may be undefined, and then it cannot be an object key
                  props.isCurrent && props.currentClass,
                )}
                // The trigger of a card is a link by default, and this one is no link.
                role='button'
                aria-label={label()}
                aria-current={props.isCurrent ? 'page' : undefined}
                data-context-menu-safe='true'
                data-arrow-nav-item=''
                onPointerDown={card.handlePress}
                onClick={handleClick}
                onKeyDown={card.handleKeyDown}
              >
                <RecentInstanceIcon
                  instance={props.instance}
                  state={state()}
                  installPercent={installPercent()}
                />
                <span
                  class={cn(
                    'min-w-0 duration-small truncate text-sm transition-[visibility]',
                    { invisible: !props.isExpanded },
                  )}
                >
                  {props.instance.name}
                </span>
              </ContextMenuTrigger>
            )}
            onPointerEnter={card.handlePointerEnter}
            onPointerLeave={card.handlePointerLeave}
            onFocus={card.handleFocus}
            onBlur={card.handleBlur}
          />
          <RecentInstanceCard
            instance={props.instance}
            stateText={stateText()}
            ref={card.setCard}
            onFocusOut={card.handleCardFocusOut}
            onPlayKeyDown={card.handlePlayKeyDown}
            // The card closes as the accounts menu takes the focus: its row gets it back.
            returnFocusTo={card.returnToRow}
          />
        </HoverCard>
      </InstanceMenu>

      <Show when={props.isExpanded}>
        <InstanceActionButton
          // As tall as the row and rounded as it is: the end of the row.
          class='
            top-0 right-0 absolute opacity-0 disabled:opacity-0
            aria-disabled:opacity-0
            focus-visible:transition-none
            group-focus-within:opacity-100 group-hover:opacity-100
            group-focus-within:disabled:opacity-50
            group-focus-within:aria-disabled:opacity-50
            group-hover:disabled:opacity-50 group-hover:aria-disabled:opacity-50
          '
          instance={props.instance}
          data-recent-play=''
          onKeyDown={card.handlePlayKeyDown}
        />
      </Show>
    </div>
  );
};
