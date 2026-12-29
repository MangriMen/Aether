import type { Component } from 'solid-js';

import { createEffect, createSignal } from 'solid-js';

import {
  BrokenInstanceTile,
  useRemoveBrokenInstance,
  useRevealInExplorer,
  type BrokenInstance,
  type InstanceView,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { CombinedDialog, ContextMenuTrigger } from '@/shared/ui-kit';
import { cn, isNil } from '@/shared/utils';

import { BrokenInstanceContextMenu } from './BrokenInstanceContextMenu';
import { BrokenInstanceDetailsDialog } from './BrokenInstanceDetailsDialog';

export type BrokenInstanceCardProps = {
  instance: BrokenInstance;
  view?: InstanceView;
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
  const [{ t }] = useTranslation();

  const [showDetails, setShowDetails] = createSignal(false);
  const [showRemoveModal, setShowRemoveModal] = createSignal(false);

  createEffect(
    () => showDetails() || showRemoveModal(),
    (isOpen) => props.onDialogOpenChange?.(isOpen),
    { defer: true },
  );

  let wrapper: HTMLDivElement | undefined;

  const { mutate: removeBroken } = useRemoveBrokenInstance();
  const { mutate: revealInExplorer } = useRevealInExplorer();

  const handleOpenFolder = () => {
    const dir = props.instance.dir;

    if (!isNil(dir)) {
      void revealInExplorer({ path: dir });
    }
  };

  // Neither dialog has a trigger, so the focus would fall to the page and the arrow keys would stop.
  const returnFocusToCard = (event: Event) => {
    event.preventDefault();
    wrapper?.querySelector('button')?.focus();
  };

  const askToRemove = () => {
    setShowDetails(false);
    setShowRemoveModal(true);
  };

  const handleRemove = () =>
    removeBroken(props.instance.id).then(
      () => setShowRemoveModal(false),
      // The dialog stays open; the mutation shows the error.
      () => {},
    );

  return (
    <>
      <div
        class={cn('group relative', { 'p-0.5': props.view !== 'rows' })}
        ref={(element) => (wrapper = element)}
      >
        <BrokenInstanceContextMenu
          onOpenChange={props.onMenuOpenChange}
          onOpenFolder={handleOpenFolder}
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
        onOpenFolder={handleOpenFolder}
        onRemove={askToRemove}
        onCloseAutoFocus={returnFocusToCard}
      />

      <CombinedDialog
        variant='destructive'
        open={showRemoveModal()}
        onOpenChange={setShowRemoveModal}
        header={t('instance.broken.removeTitle', { id: props.instance.id })}
        description={
          isNil(props.instance.dir)
            ? t('instance.broken.removeRecord')
            : t('instance.broken.removeFolder')
        }
        buttonOkVariant='destructive'
        buttonOkText={t('common.remove')}
        onOk={handleRemove}
        onCancel={() => setShowRemoveModal(false)}
        onCloseAutoFocus={returnFocusToCard}
      />
    </>
  );
};
