import type { DialogRootProps } from '@kobalte/core/dialog';
import type { ComponentProps, JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { mergeProps, Show, splitProps } from 'solid-js';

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

  const mergedProps = mergeProps(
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

  const [local, others] = splitProps(mergedProps, [
    'variant',
    'header',
    'description',
    'buttonOkVariant',
    'buttonOkText',
    'buttonCancelText',
    'onOk',
    'onCancel',
    'onCloseAutoFocus',
  ]);

  return (
    <Dialog {...others}>
      <DialogContent
        variant={local.variant}
        onCloseAutoFocus={local.onCloseAutoFocus}
      >
        <Show when={local.header}>
          <DialogHeader class='text-lg'>
            <DialogTitle class='text-lg'>{local.header}</DialogTitle>
          </DialogHeader>
        </Show>
        <Show when={local.description}>
          <DialogDescription class='text-base'>
            {local.description}
          </DialogDescription>
        </Show>
        <DialogFooter>
          <Button variant={local.buttonOkVariant} onClick={local.onOk}>
            {local.buttonOkText}
          </Button>
          <Button variant='secondary' onClick={local.onCancel}>
            {local.buttonCancelText}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
