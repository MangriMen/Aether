import type { DialogRootProps } from '@kobalte/core/dialog';
import type { Component } from 'solid-js';

import { Dialog, DialogContent } from '@/shared/ui-kit';

import type { CreateInstanceExits } from '../model/tabs';

import { CreateInstanceDialogBody } from './CreateInstanceDialogBody';

export type CreateInstanceDialogProps = DialogRootProps & CreateInstanceExits;

export const CreateInstanceDialog: Component<CreateInstanceDialogProps> = (
  props,
) => {
  // Plain: read by a submit that waits, where a signal write would be held.
  let isDismissed = false;

  const handleOpenChange = (isOpen: boolean) => {
    isDismissed = !isOpen;
    props.onOpenChange?.(isOpen);
  };

  // The first field of the first tab, not the tabs above it: a name can be typed at once.
  const focusName = (event: Event) => {
    const input =
      event.currentTarget instanceof Element
        ? event.currentTarget.querySelector('input')
        : null;

    if (input) {
      event.preventDefault();
      input.focus();
    }
  };

  return (
    <Dialog {...props} onOpenChange={handleOpenChange}>
      {/* Two columns, edge to edge; only the right one scrolls. */}
      <DialogContent
        class='
          max-w-180 gap-0 p-0 grid-cols-[11.5rem_minmax(0,1fr)]
          [@media(min-height:600px)]:grid-cols-[13.5rem_minmax(0,1fr)]
          grid-rows-[minmax(0,1fr)] overflow-hidden
        '
        onOpenAutoFocus={focusName}
      >
        <CreateInstanceDialogBody
          onOpenChange={handleOpenChange}
          isDismissed={() => isDismissed}
          onOpenPlugins={props.onOpenPlugins}
          onOpenModpacks={props.onOpenModpacks}
        />
      </DialogContent>
    </Dialog>
  );
};
