import type { Component } from 'solid-js';

import { createEffect, createSignal, Show } from 'solid-js';

import {
  BrokenInstanceRemoveDialog,
  BrokenInstanceTile,
  useBrokenInstanceActions,
  type BrokenInstance,
  type InstanceCardView,
} from '@/features/instance';
import { ContextMenuTrigger } from '@/shared/ui-kit';
import { isNil } from '@/shared/utils';

import {
  getPressedState,
  SELECT_PLACE_ATTRIBUTE,
  useCardSelection,
} from '../model/selectionContext';
import { BrokenInstanceContextMenu } from './BrokenInstanceContextMenu';
import { BrokenInstanceDetailsDialog } from './BrokenInstanceDetailsDialog';
import { InstanceSelectMark } from './InstanceSelectMark';
import { InstanceSelectMenuItem } from './InstanceSelectMenuItem';

export type BrokenInstanceCardProps = {
  instance: BrokenInstance;
  view?: InstanceCardView;
  /** Which of the places of the instance this is, for the selection. */
  place?: string;
  /** Its menu and dialogs live inside the card. */
  onMenuOpenChange?: (isOpen: boolean) => void;
  onDialogOpenChange?: (isOpen: boolean) => void;
};

/**
 * An instance the launcher stores but cannot read, in the list with the others so it does not
 * just disappear. It cannot be launched or edited: the click shows what is known of it, and the
 * user can look at its folder or delete it, here or from the menu.
 */
export const BrokenInstanceCard: Component<BrokenInstanceCardProps> = (
  props,
) => {
  const [showDetails, setShowDetails] = createSignal(false);
  const actions = useBrokenInstanceActions(() => props.instance);

  createEffect(
    () => showDetails() || actions.isAsking(),
    (isOpen) => props.onDialogOpenChange?.(isOpen),
    { defer: true },
  );

  let wrapper: HTMLDivElement | undefined;

  const selection = useCardSelection();
  const place = () => props.place ?? props.instance.id;
  const isSelected = () => selection.isSelected(props.instance);

  // Neither dialog has a trigger, so the focus would fall to the page and the arrow keys would stop.
  const returnFocusToCard = (event: Event) => {
    event.preventDefault();
    wrapper?.querySelector('button')?.focus();
  };

  const askToRemove = () => {
    setShowDetails(false);
    actions.setIsAsking(true);
  };

  return (
    <>
      <div class='group relative' ref={(element) => (wrapper = element)}>
        <BrokenInstanceContextMenu
          onOpenChange={props.onMenuOpenChange}
          onOpenFolder={actions.openFolder}
          onRemove={askToRemove}
          disableOpenFolder={isNil(props.instance.dir)}
          extraItems={
            props.view === 'tile'
              ? undefined
              : (afterMenuClosed) => (
                  <InstanceSelectMenuItem
                    instance={props.instance}
                    place={place()}
                    afterMenuClosed={afterMenuClosed}
                  />
                )
          }
        >
          <ContextMenuTrigger
            as={BrokenInstanceTile}
            data-context-menu-safe='true'
            data-arrow-nav-item=''
            {...{ [SELECT_PLACE_ATTRIBUTE]: place() }}
            aria-haspopup={selection.isMode() ? undefined : 'dialog'}
            aria-pressed={getPressedState(selection, props.instance)}
            isSelected={isSelected()}
            onClick={(event: MouseEvent) => {
              if (!selection.press(props.instance, place(), event)) {
                setShowDetails(true);
              }
            }}
            onKeyDown={(event: KeyboardEvent) =>
              selection.keyDown(event, props.instance, place())
            }
            instance={props.instance}
            view={props.view}
          />
        </BrokenInstanceContextMenu>
        <Show when={selection.isEnabled()}>
          <InstanceSelectMark
            instance={props.instance}
            place={place()}
            view={props.view ?? 'grid'}
          />
        </Show>
      </div>

      <BrokenInstanceDetailsDialog
        instance={props.instance}
        open={showDetails()}
        onOpenChange={setShowDetails}
        onOpenFolder={actions.openFolder}
        onRemove={askToRemove}
        onCloseAutoFocus={returnFocusToCard}
      />

      <BrokenInstanceRemoveDialog
        instance={props.instance}
        open={actions.isAsking()}
        onOpenChange={actions.setIsAsking}
        onConfirm={actions.remove}
        onCloseAutoFocus={returnFocusToCard}
      />
    </>
  );
};
