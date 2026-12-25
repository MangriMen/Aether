import type { DialogRootProps } from '@kobalte/core/dialog';
import type { ComponentProps, JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createSignal, merge, Show, omit } from 'solid-js';

import type { ButtonProps } from '../primitives/Button';
import type { DialogContentProps } from '../primitives/Dialog';

import { Button } from '../primitives/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../primitives/Dialog';
import { useUiKitLabels } from '../primitives/UiKitLabels';

export type CombinedDialogProps = DialogRootProps &
  Pick<DialogContentProps, 'variant'> & {
    header?: JSX.Element;
    description?: JSX.Element;
    buttonOkText?: string;
    buttonCancelText?: string;
    buttonOkVariant?: ButtonProps['variant'];
    onOk?: ComponentProps<'button'>['onClick'];
    onCancel?: ComponentProps<'button'>['onClick'];
    onCloseAutoFocus?: DialogContentProps['onCloseAutoFocus'];
  };

export const CombinedDialog: Component<CombinedDialogProps> = (props) => {
  const labels = useUiKitLabels();

  const mergedProps = merge(
    {
      // Getters keep the defaults reactive, so they follow locale changes.
      get buttonOkText() {
        return labels.ok;
      },
      get buttonCancelText() {
        return labels.cancel;
      },
    },
    props,
  );

  const others = omit(
    mergedProps,
    'variant',
    'header',
    'description',
    'buttonOkVariant',
    'buttonOkText',
    'buttonCancelText',
    'onOk',
    'onCancel',
    'onCloseAutoFocus',
  );

  const [cancelButton, setCancelButton] = createSignal<HTMLButtonElement>();

  // The first button is the one that confirms. Where that loses something, Enter must not do it.
  const focusCancelIfDestructive = (e: Event) => {
    if (mergedProps.buttonOkVariant !== 'destructive') {
      return;
    }

    e.preventDefault();
    cancelButton()?.focus();
  };

  return (
    <Dialog {...others}>
      <DialogContent
        variant={mergedProps.variant}
        onCloseAutoFocus={mergedProps.onCloseAutoFocus}
        onOpenAutoFocus={focusCancelIfDestructive}
      >
        <Show when={mergedProps.header}>
          <DialogHeader class='text-lg'>
            <DialogTitle class='text-lg'>{mergedProps.header}</DialogTitle>
          </DialogHeader>
        </Show>
        <Show when={mergedProps.description}>
          <DialogDescription class='text-base'>
            {mergedProps.description}
          </DialogDescription>
        </Show>
        <DialogFooter>
          <Button
            variant={mergedProps.buttonOkVariant}
            onClick={mergedProps.onOk}
          >
            {mergedProps.buttonOkText}
          </Button>
          <Button
            ref={setCancelButton}
            variant='secondary'
            onClick={mergedProps.onCancel}
          >
            {mergedProps.buttonCancelText}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
