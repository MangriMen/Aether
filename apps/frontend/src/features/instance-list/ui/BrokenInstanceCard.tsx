import type { Component } from 'solid-js';

import { createEffect, createSignal } from 'solid-js';

import {
  BrokenInstanceRemoveDialog,
  BrokenInstanceTile,
  useBrokenInstanceActions,
  type BrokenInstance,
  type InstanceCardView,
} from '@/features/instance';
import { ContextMenuTrigger } from '@/shared/ui-kit';
import { isNil } from '@/shared/utils';

import { BrokenInstanceContextMenu } from './BrokenInstanceContextMenu';
import { BrokenInstanceDetailsDialog } from './BrokenInstanceDetailsDialog';

export type BrokenInstanceCardProps = {
  instance: BrokenInstance;
  view?: InstanceCardView;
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
        >
          <ContextMenuTrigger
            as={BrokenInstanceTile}
            data-context-menu-safe='true'
            data-arrow-nav-item=''
            aria-haspopup='dialog'
            onClick={() => setShowDetails(true)}
            instance={props.instance}
            view={props.view}
          />
        </BrokenInstanceContextMenu>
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
