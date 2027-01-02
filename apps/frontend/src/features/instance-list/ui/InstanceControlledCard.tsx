import type { Component } from 'solid-js';

import { useNavigate } from '@solidjs/router';
import { createEffect, createMemo, Show } from 'solid-js';

import type { InstanceCardProps } from '@/features/instance';

import {
  InstanceActionButton,
  InstanceCard,
  InstanceMenu,
  useRunningInstancesContext,
  INSTANCE_ROUTES,
  getInstanceCardOverlayClass,
} from '@/features/instance';
import { useInstanceGroupsMenu } from '@/features/instance-groups';
import { ContextMenuTrigger } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import {
  getPressedState,
  SELECT_PLACE_ATTRIBUTE,
  useCardSelection,
} from '../model/selectionContext';
import { InstanceSelectMark } from './InstanceSelectMark';
import { InstanceSelectMenuItem } from './InstanceSelectMenuItem';

export type InstanceControlledCardProps = Pick<
  InstanceCardProps,
  'instance' | 'view'
> & {
  /** Which of the places of the instance this is, for the selection. */
  place?: string;
  /** The menu and the question before a removal live inside the card. */
  onMenuOpenChange?: (isOpen: boolean) => void;
  onDialogOpenChange?: (isOpen: boolean) => void;
  /** A group was created from the menu of the card. */
  onNewGroupSaved?: () => void;
};

export const InstanceControlledCard: Component<InstanceControlledCardProps> = (
  props,
) => {
  const navigate = useNavigate();

  const goToInstancePage = () => {
    navigate(INSTANCE_ROUTES.INSTANCE(props.instance.id));
  };

  const [, { get }] = useRunningInstancesContext();
  const runningInstanceData = createMemo(() => get(props.instance.id));

  const isRow = () => props.view === 'rows';
  // A tile has a place for the button beside its words, so it is always in sight.
  const isTile = () => props.view === 'tile';
  const isNotInstalled = () => props.instance.installStage === 'not_installed';
  // Buttons that cannot be pressed would stand out all over the list. One that shows an
  // install or a launch going on stays in sight.
  const isHiddenTillHover = () => isNotInstalled() && !isTile();

  const groupsMenu = useInstanceGroupsMenu(() => props.instance.id, {
    onNewGroupSaved: () => props.onNewGroupSaved?.(),
    onMenuOpenChange: (isOpen) => props.onMenuOpenChange?.(isOpen),
    onDialogOpenChange: (isOpen) => props.onDialogOpenChange?.(isOpen),
  });

  const selection = useCardSelection();
  const place = () => props.place ?? props.instance.id;
  const isSelected = () => selection.isSelected(props.instance);

  let overlay: HTMLDivElement | undefined;
  let wrapper: HTMLDivElement | undefined;

  // The buttons over the card go while something is selected: the card takes their focus.
  createEffect(
    () => selection.isMode(),
    (isMode) => {
      if (isMode && overlay?.contains(document.activeElement)) {
        wrapper?.querySelector('button')?.focus();
      }
    },
  );

  // Under the button it would cover the rows the pointer is going to next; a tile is at the
  // bottom of the page.
  const placement = () => {
    if (isTile()) {
      return 'top';
    }

    return isRow() ? 'left' : 'bottom';
  };

  return (
    <div
      ref={(element: HTMLDivElement) => (wrapper = element)}
      class='group relative'
      data-flight-scope={props.instance.id}
    >
      <InstanceMenu
        instance={props.instance}
        onOpenChange={groupsMenu.onOpenChange}
        onRemoveDialogOpenChange={groupsMenu.onRemoveDialogOpenChange}
        // A tile is of a few instances: no groups are on the page.
        extraItems={
          isTile()
            ? undefined
            : (afterMenuClosed, isDisabled) => (
                <>
                  <InstanceSelectMenuItem
                    instance={props.instance}
                    place={place()}
                    afterMenuClosed={afterMenuClosed}
                    disabled={isDisabled()}
                  />
                  {groupsMenu.extraItems(afterMenuClosed, isDisabled)}
                </>
              )
        }
      >
        <ContextMenuTrigger
          as={InstanceCard}
          data-context-menu-safe='true'
          data-arrow-nav-item=''
          {...{ [SELECT_PLACE_ATTRIBUTE]: place() }}
          aria-pressed={getPressedState(selection, props.instance)}
          isSelected={isSelected()}
          onClick={(event: MouseEvent) => {
            if (!selection.press(props.instance, place(), event)) {
              goToInstancePage();
            }
          }}
          onKeyDown={(event: KeyboardEvent) =>
            selection.keyDown(event, props.instance, place())
          }
          isLoading={runningInstanceData()?.isLoading}
          isRunning={runningInstanceData()?.isRunning}
          instance={props.instance}
          view={props.view}
        />
      </InstanceMenu>

      {/* Lies over the picture, so the button keeps to its corner at any width of the card;
          in a row and in a tile, at the right edge. */}
      <div
        ref={(element: HTMLDivElement) => (overlay = element)}
        class={getInstanceCardOverlayClass(props.view)}
        // While something is selected a press on the card only marks it.
        hidden={selection.isMode()}
      >
        <InstanceActionButton
          class={cn(
            `
              p-0 pointer-events-auto z-50 transition-opacity
              focus-visible:transition-none
            `,
            {
              'opacity-0 group-hover:opacity-100 focus-within:opacity-100':
                !isTile(),
              // Of a not installed instance it stays faded, where it is in sight.
              'disabled:opacity-90': !isNotInstalled(),
              // By name: a disabled button has an opacity of its own, which would show it.
              'disabled:opacity-0 group-hover:disabled:opacity-90':
                isHiddenTillHover(),
              'right-1 bottom-1 absolute': !isRow() && !isTile(),
              'size-8': isRow(),
              'size-9': isTile(),
            },
          )}
          instance={props.instance}
          flies
          placement={placement()}
        />
      </div>

      <Show when={selection.isEnabled()}>
        <InstanceSelectMark
          instance={props.instance}
          place={place()}
          view={props.view ?? 'grid'}
        />
      </Show>
    </div>
  );
};
