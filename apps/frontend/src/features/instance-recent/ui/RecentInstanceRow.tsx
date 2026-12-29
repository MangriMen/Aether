import type { Component } from 'solid-js';

import { useNavigate } from '@solidjs/router';
import { createMemo, Show } from 'solid-js';

import {
  INSTANCE_ROUTES,
  InstanceActionButton,
  InstanceIcon,
  InstanceMenu,
  useRunningInstancesContext,
  type Instance,
} from '@/features/instance';
import { formatRelativeTime } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import {
  ContextMenuTrigger,
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
  IconButton,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { getRecentInstanceState } from '../model/recentInstances';

const findPlayButton = (container: HTMLElement | undefined) =>
  container?.querySelector<HTMLElement>('button[data-recent-play]');

const isShortcut = (event: KeyboardEvent) =>
  event.altKey || event.ctrlKey || event.metaKey;

/** The wait before the card of the first instance; its neighbours' follow at once. */
const OPEN_DELAY = 280;
const CLOSE_DELAY = 140;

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
  const [{ t, locale }] = useTranslation();

  const [, { get }] = useRunningInstancesContext();
  const state = createMemo(() =>
    getRecentInstanceState(props.instance.installStage, get(props.instance.id)),
  );

  // Read for an install alone: the row then follows its bar.
  const installPercent = createMemo(() => {
    const fraction = state() === 'installing' ? props.installFraction : null;

    return fraction === null ? null : Math.round(fraction * 100);
  });

  const stateText = () => {
    const current = state();

    if (!current) {
      return current;
    }

    const text = t(`navigation.instanceState.${current}`);
    const percent = installPercent();

    return percent === null ? text : `${text} ${percent}%`;
  };

  const label = () => {
    const open = t('navigation.openInstance', { name: props.instance.name });
    const text = stateText();

    return text ? `${open}, ${text}` : open;
  };

  const playedText = () =>
    props.instance.lastPlayed
      ? t('instance.lastPlayed', {
          date: formatRelativeTime(props.instance.lastPlayed, locale()),
        })
      : t('instance.neverPlayed');

  let row: HTMLDivElement | undefined;
  let card: HTMLElement | undefined;

  // Plain variables: read by the handlers alone.
  let isHovered = false;
  let isFocused = false;
  // After a press or a dismissal, until the pointer or the focus leaves.
  let isHeldBack = false;
  let isFocusWanted = false;

  const trigger = () => row!.querySelector<HTMLElement>('button')!;

  const playButton = () => findPlayButton(props.isExpanded ? row : card);

  const handleCardOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      props.onCardOpenChange(false);
      return;
    }

    // A timer of the card may outlive what started it.
    const isWanted = isHovered || isFocused;

    if (isWanted && !isHeldBack && !props.isExpanded && !props.isMenuOpen) {
      props.onCardOpenChange(true);
    }
  };

  const handlePointerLeave = () => {
    isHovered = false;
    isHeldBack = false;
  };

  const handleFocus = (event: FocusEvent) => {
    const target = event.currentTarget as HTMLElement;

    // A press or a menu that closed focuses the row too; only the keyboard asks for the card.
    if (!target.matches(':focus-visible')) {
      event.preventDefault();
      return;
    }

    isFocused = true;
  };

  const handleBlur = () => {
    isFocused = false;
    isHeldBack = false;
  };

  const handlePress = () => {
    isHeldBack = true;
    props.onCardOpenChange(false);
  };

  const handleClick = () => {
    handlePress();
    void navigate(INSTANCE_ROUTES.INSTANCE(props.instance.id));
    props.onSelect();
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    // A modified arrow is a shortcut (Alt+Left goes back).
    if (isShortcut(event)) {
      return;
    }

    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') {
      return;
    }

    // Not for the arrows of the sidebar, which would go to another row.
    event.preventDefault();
    event.stopPropagation();

    if (event.key !== 'ArrowRight') {
      return;
    }

    if (props.isExpanded || props.isCardOpen) {
      playButton()?.focus();
    } else {
      isHeldBack = false;
      isFocusWanted = true;
      props.onCardOpenChange(true);
    }
  };

  const handlePlayKeyDown = (event: KeyboardEvent) => {
    // The card is at the end of the document: Tab goes on from the row instead.
    if (event.key === 'Tab') {
      isHeldBack = true;
      props.onCardOpenChange(false);
      trigger().focus();
      return;
    }

    if (isShortcut(event)) {
      return;
    }

    if (event.key === 'ArrowLeft' || event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      trigger().focus();

      // After the focus has moved: leaving the button clears it.
      if (event.key === 'Escape') {
        isHeldBack = true;
        props.onCardOpenChange(false);
      }
    }
  };

  const setCard = (element: HTMLElement) => {
    card = element;

    if (isFocusWanted) {
      isFocusWanted = false;
      // Not in the document yet.
      queueMicrotask(() => findPlayButton(element)?.focus());
    }
  };

  const handleCardFocusOut = (event: FocusEvent) => {
    const next = event.relatedTarget;
    const left = event.target as HTMLElement;

    if (next instanceof Node) {
      if (!(card?.contains(next) || row?.contains(next))) {
        props.onCardOpenChange(false);
      }

      return;
    }

    queueMicrotask(() => settleLostFocus(left));
  };

  // A launch blocks Play and then puts Stop in its place: nobody has left the card.
  const settleLostFocus = (left: HTMLElement) => {
    if (!left.isConnected) {
      findPlayButton(card)?.focus();
    } else if (left.matches(':disabled')) {
      trigger().focus();
    } else {
      props.onCardOpenChange(false);
    }
  };

  return (
    <div
      ref={(element) => {
        row = element;
      }}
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
          open={!props.isExpanded && !props.isMenuOpen && props.isCardOpen}
          onOpenChange={handleCardOpenChange}
          openDelay={props.isAnyCardOpen ? 0 : OPEN_DELAY}
          closeDelay={CLOSE_DELAY}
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
                  props.isExpanded &&
                    'group-hover:pr-10 group-focus-within:pr-10',
                  props.isCurrent && props.currentClass,
                )}
                // The trigger of a card is a link by default, and this one is no link.
                role='button'
                aria-label={label()}
                aria-current={props.isCurrent ? 'page' : undefined}
                data-context-menu-safe='true'
                data-arrow-nav-item=''
                onPointerDown={handlePress}
                onClick={handleClick}
                onKeyDown={handleKeyDown}
              >
                <span class='relative shrink-0'>
                  <InstanceIcon
                    class={cn(
                      'size-6 rounded-sm',
                      state() === 'notInstalled' && 'opacity-50 grayscale',
                    )}
                    src={props.instance.iconPath ?? undefined}
                    alt=''
                  />
                  <Show when={state() === 'launching' || state() === 'running'}>
                    <span
                      class={cn(
                        '-top-1 -right-1 size-2.5 absolute rounded-full',
                        state() === 'running'
                          ? 'bg-success'
                          : 'animate-pulse bg-warning',
                      )}
                    />
                  </Show>
                  <Show when={state() === 'installing'}>
                    <span
                      class={cn(
                        'inset-x-0 -bottom-1 h-1 absolute overflow-hidden rounded-full',
                        installPercent() === null
                          ? 'animate-pulse bg-warning'
                          : 'bg-warning/30',
                      )}
                    >
                      <Show when={installPercent() !== null}>
                        <span
                          data-install-fill=''
                          class='inset-0 bg-warning duration-small absolute transition-transform'
                          style={{
                            transform: `translateX(${(installPercent() ?? 0) - 100}%)`,
                          }}
                        />
                      </Show>
                    </span>
                  </Show>
                </span>
                <span
                  class={cn(
                    'min-w-0 duration-small truncate text-sm transition-[visibility]',
                    !props.isExpanded && 'invisible',
                  )}
                >
                  {props.instance.name}
                </span>
              </ContextMenuTrigger>
            )}
            onPointerEnter={() => {
              isHovered = true;
            }}
            onPointerLeave={handlePointerLeave}
            onFocus={handleFocus}
            onBlur={handleBlur}
          />
          <HoverCardContent
            ref={setCard}
            class='gap-3 flex items-center'
            onFocusOut={handleCardFocusOut}
          >
            <div class='min-w-0 max-w-60 flex flex-col'>
              <span class='truncate font-medium'>{props.instance.name}</span>
              <span class='text-sm text-muted-foreground capitalize'>
                {props.instance.loader} {props.instance.gameVersion}
              </span>
              <span class='text-sm text-muted-foreground first-letter:uppercase'>
                {stateText() ?? playedText()}
              </span>
            </div>
            <InstanceActionButton
              instance={props.instance}
              data-recent-play=''
              onKeyDown={handlePlayKeyDown}
            />
          </HoverCardContent>
        </HoverCard>
      </InstanceMenu>

      <Show when={props.isExpanded}>
        <InstanceActionButton
          class='
            top-0.5 right-0.5 absolute opacity-0 disabled:opacity-0
            group-focus-within:opacity-100 group-hover:opacity-100
            group-focus-within:disabled:opacity-50
            group-hover:disabled:opacity-50
          '
          instance={props.instance}
          data-recent-play=''
          onKeyDown={handlePlayKeyDown}
        />
      </Show>
    </div>
  );
};
