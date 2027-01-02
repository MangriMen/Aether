import type { DialogRootProps } from '@kobalte/core/dialog';
import type { ComponentProps, JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { Dynamic } from '@solidjs/web';
import { createSignal, merge, Show, omit } from 'solid-js';

import { cn } from '@/shared/utils';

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
  Pick<ComponentProps<typeof Dialog>, 'coversToasts'> &
  Pick<DialogContentProps, 'variant'> & {
    header?: JSX.Element;
    description?: JSX.Element;
    descriptionClass?: string;
    /**
     * More about what is asked, below the description and not a part of it: it may arrive while
     * the dialog is open, and it brings its own scrolling.
     */
    details?: Component;
    buttonOkText?: string;
    buttonCancelText?: string;
    buttonOkVariant?: ButtonProps['variant'];
    /** Enter must not say yes: the refusal comes first and holds the focus. */
    safeDefault?: boolean;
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
    'descriptionClass',
    'details',
    'buttonOkVariant',
    'safeDefault',
    'buttonOkText',
    'buttonCancelText',
    'onOk',
    'onCancel',
    'onCloseAutoFocus',
  );

  const [okButton, setOkButton] = createSignal<HTMLButtonElement>();
  const [cancelButton, setCancelButton] = createSignal<HTMLButtonElement>();

  // A button takes the focus, not the description before it: the one that confirms, unless that
  // loses something or gives something away, where Enter must not do it.
  const focusButton = (e: Event) => {
    const button =
      mergedProps.safeDefault || mergedProps.buttonOkVariant === 'destructive'
        ? cancelButton()
        : okButton();

    e.preventDefault();
    button?.focus();
  };

  const confirmButton = () => (
    <Button
      ref={setOkButton}
      variant={mergedProps.buttonOkVariant}
      onClick={mergedProps.onOk}
    >
      {mergedProps.buttonOkText}
    </Button>
  );

  const refuseButton = () => (
    <Button
      ref={setCancelButton}
      variant='secondary'
      onClick={mergedProps.onCancel}
    >
      {mergedProps.buttonCancelText}
    </Button>
  );

  return (
    <Dialog {...others}>
      {/* Only the description scrolls: in a low window a long one must not take the buttons
          with it. */}
      <DialogContent
        class='flex flex-col overflow-hidden'
        variant={mergedProps.variant}
        onCloseAutoFocus={mergedProps.onCloseAutoFocus}
        onOpenAutoFocus={focusButton}
      >
        <Show when={mergedProps.header}>
          {/* The height is limited: a heading can carry a name from outside, and an endless
              one would leave the description no room. */}
          <DialogHeader class='max-h-24 pr-8 shrink-0 overflow-y-auto text-lg'>
            <DialogTitle class='text-lg/snug wrap-anywhere'>
              {mergedProps.header}
            </DialogTitle>
          </DialogHeader>
        </Show>
        {/* One block, so that details with nothing to show take no room of their own. */}
        <div class='min-h-0 flex flex-col'>
          <Show when={mergedProps.description}>
            <DialogDescription
              // A scroller has to be focusable to be scrolled by the keyboard.
              tabindex={0}
              class={cn(
                `
                  min-h-0 rounded-sm text-base wrap-anywhere overflow-y-auto
                  focus-visible:ring-ring focus-visible:ring-2
                  focus-visible:outline-none focus-visible:ring-inset
                `,
                mergedProps.descriptionClass,
              )}
            >
              {mergedProps.description}
            </DialogDescription>
          </Show>
          <Show when={mergedProps.details}>
            {(Details) => <Dynamic component={Details()} />}
          </Show>
        </div>
        <DialogFooter class='shrink-0'>
          <Show
            when={mergedProps.safeDefault}
            fallback={
              <>
                {confirmButton()}
                {refuseButton()}
              </>
            }
          >
            {refuseButton()}
            {confirmButton()}
          </Show>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
