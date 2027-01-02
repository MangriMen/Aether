import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ComponentProps, JSX, ValidComponent } from '@solidjs/web';
import type { VariantProps } from 'class-variance-authority';
import type { Component } from 'solid-js';

import * as DialogPrimitive from '@kobalte/core/dialog';
import IconMdiClose from '~icons/mdi/close';
import { cva } from 'class-variance-authority';
import { createContext, createEffect, omit, Show, useContext } from 'solid-js';

import { cn } from '@/shared/utils';

import { createResizableWidth } from '../lib/createResizableWidth';
import { toastCover } from '../lib/createToastCover';
import { returnFocus } from '../lib/focusReturn';
import { registerOpenDialog } from '../lib/openDialogs';
import { IconButton } from './IconButton';
import { useUiKitLabels } from './UiKitLabels';

type DialogProps = DialogPrimitive.DialogRootProps & {
  /** The URL opens and closes this dialog. */
  urlBound?: boolean;
  /** While this dialog is open, no toast is drawn over it or takes a press or the focus. */
  coversToasts?: boolean | undefined;
};

/** What had the focus before the dialog put the toasts out of its reach. */
const FocusBeforeCoverContext = createContext<() => Element | null>(() => null);

// Keeps the list of open dialogs, which Back closes from the top.
const Dialog: Component<DialogProps> = (props) => {
  const rest = omit(props, 'urlBound', 'coversToasts');

  let focusedBeforeCover: Element | null = null;

  createEffect(
    () => ({ open: props.open, urlBound: props.urlBound ?? false }),
    ({ open, urlBound }) =>
      open
        ? registerOpenDialog({
            urlBound,
            dismiss: () => props.onOpenChange?.(false),
          })
        : undefined,
  );

  createEffect(
    () => Boolean(props.open && props.coversToasts),
    (covers) => {
      if (!covers) {
        return;
      }

      // The question may come from a toast, whose button is about to lose the focus.
      focusedBeforeCover = document.activeElement;

      return toastCover.cover();
    },
  );

  return (
    <FocusBeforeCoverContext value={() => focusedBeforeCover}>
      <DialogPrimitive.Root {...rest} />
    </FocusBeforeCoverContext>
  );
};

const DialogTrigger = DialogPrimitive.Trigger;

const DialogPortal: Component<DialogPrimitive.DialogPortalProps> = (props) => {
  const rest = omit(props, 'children');
  return (
    <DialogPrimitive.Portal {...rest}>
      <div
        class='
          inset-0
          sm:items-center
          fixed z-50 flex items-start justify-center
        '
      >
        {props.children}
      </div>
    </DialogPrimitive.Portal>
  );
};

const dialogOverlayVariants = cva(
  `
    inset-0 backdrop-blur-sm
    data-closed:animate-out data-closed:fade-out-0 data-closed:fill-mode-forwards
    data-expanded:animate-in data-expanded:fade-in-0
    fixed z-50
  `,
  {
    variants: {
      variant: {
        default: 'bg-background/80 dark:bg-[oklch(0_0_0/30%)]',
        destructive: 'bg-destructive/35',
        warning: 'bg-warning/35',
        unstyled: 'backdrop-blur-none',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

type DialogOverlayProps<T extends ValidComponent = 'div'> =
  DialogPrimitive.DialogOverlayProps<T> &
    VariantProps<typeof dialogOverlayVariants> & { class?: string | undefined };

const DialogOverlay = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, DialogOverlayProps<T>>,
) => {
  const rest = omit(props as DialogOverlayProps, 'variant', 'class');
  return (
    <DialogPrimitive.Overlay
      class={cn(dialogOverlayVariants({ variant: props.variant }), props.class)}
      {...rest}
    />
  );
};

type DialogContentProps<T extends ValidComponent = 'div'> =
  DialogPrimitive.DialogContentProps<T> &
    Pick<DialogOverlayProps, 'variant'> & {
      actions?: JSX.Element;
      showActions?: boolean;
      class?: string | undefined;
      children?: JSX.Element;
      /**
       * Lets the user drag the side edges to change the width, like a window. The options below
       * are read once. Keep the content from scrolling as a whole (`overflow-hidden` and an inner
       * scroller), or the edges scroll away with it.
       */
      resizable?: boolean;
      /** Where a resizable dialog keeps its width between sessions. */
      resizeStorageKey?: string;
      /** The width of a resizable dialog, in px, before it is dragged. */
      defaultWidth?: number;
      minWidth?: number;
    };

const edgeClass = 'w-1.5 cursor-ew-resize touch-none absolute inset-y-0 z-10';

const DialogContent = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, DialogContentProps<T>>,
) => {
  const rest = omit(
    props as DialogContentProps,
    'variant',
    'actions',
    'showActions',
    'class',
    'children',
    'resizable',
    'resizeStorageKey',
    'defaultWidth',
    'minWidth',
    'onOpenAutoFocus',
    'onCloseAutoFocus',
    'onPointerDownOutside',
  );

  const resize = createResizableWidth({
    defaultWidth: props.defaultWidth ?? 512,
    // Read once as the starting value; the dialog does not follow later changes.
    // eslint-disable-next-line solid/reactivity
    minWidth: props.minWidth ?? 320,
    // Read once as the starting value; the dialog does not follow later changes.
    // eslint-disable-next-line solid/reactivity
    storageKey: props.resizeStorageKey,
  });

  const handlePointerDownOutside = (
    e: Parameters<
      NonNullable<DialogPrimitive.DialogContentOptions['onPointerDownOutside']>
    >[0],
  ) => {
    const { button } = e.detail.originalEvent;

    // The mouse's back and forward buttons navigate: closing here too would step back twice. The
    // same goes for a press inside the title bar, whose arrows do their own navigation.
    if (
      button === 3 ||
      button === 4 ||
      (e.target instanceof Element &&
        e.target.closest('[data-ignore-outside-click]'))
    ) {
      e.preventDefault();
    }

    props.onPointerDownOutside?.(e);
  };

  const labels = useUiKitLabels();

  // The dialogs are controlled, so there is no trigger for Kobalte to return focus to.
  // Focus is about to move into the dialog: this is where the user was.
  let previouslyFocused: HTMLElement | undefined;
  const focusedBeforeCover = useContext(FocusBeforeCoverContext);

  const handleOpenAutoFocus = (e: Event) => {
    const active =
      document.activeElement === document.body
        ? (focusedBeforeCover() ?? document.body)
        : document.activeElement;
    previouslyFocused = active instanceof HTMLElement ? active : undefined;
    props.onOpenAutoFocus?.(e);
  };

  const handleCloseAutoFocus = (e: Event) => {
    props.onCloseAutoFocus?.(e);

    // A dialog that takes the focus itself is not told of the opening.
    const target = previouslyFocused ?? focusedBeforeCover();

    if (
      e.defaultPrevented ||
      !(target instanceof HTMLElement) ||
      !target.isConnected
    ) {
      return;
    }

    e.preventDefault();
    returnFocus(target);
  };

  return (
    <DialogPortal>
      <DialogOverlay variant={props.variant} />
      {/* A new duration here goes into DIALOG_CLOSE_MS of `shared/dialogs` too. */}
      <DialogPrimitive.Content
        onPointerDownOutside={handlePointerDownOutside}
        onOpenAutoFocus={handleOpenAutoFocus}
        onCloseAutoFocus={handleCloseAutoFocus}
        class={cn(
          {
            [`
              max-w-lg gap-2 bg-popover/hard p-6 shadow-lg
              data-closed:animate-out data-closed:fade-out-0
              data-closed:zoom-out-95 data-closed:fill-mode-forwards
              data-expanded:animate-in data-expanded:fade-in-0
              data-expanded:zoom-in-95
              sm:rounded-lg
              fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100vh-80px)] w-full
              -translate-1/2 overflow-y-auto border duration-200
            `]: props.variant !== 'unstyled',
            'max-w-[calc(100vw-32px)] transition-none': props.resizable,
          },
          props.class,
        )}
        style={props.resizable ? { width: `${resize.width()}px` } : undefined}
        {...rest}
      >
        <Show when={props.resizable}>
          <div
            class={cn(edgeClass, 'left-0')}
            role='separator'
            aria-orientation='vertical'
            {...resize.edgeHandlers(-1)}
          />
          <div
            class={cn(edgeClass, 'right-0')}
            role='separator'
            aria-orientation='vertical'
            {...resize.edgeHandlers(1)}
          />
        </Show>
        {props.children}
        <Show when={props.showActions ?? true}>
          {/* In the corner of the padding, level with the first line of the title: both are as
              high. A dialog with another padding than p-6 says it in --dialog-inset. */}
          <div
            class='
              top-(--dialog-inset,1.5rem) right-(--dialog-inset,1.5rem) absolute
              flex
            '
          >
            {props.actions}
            {/* No tooltip: the dialog may focus it, and the tooltip would open
                by itself and take the first Escape. */}
            <DialogPrimitive.CloseButton
              as={IconButton}
              size='sm'
              variant='ghost'
              class='
                data-expanded:bg-accent data-expanded:text-muted-foreground
                opacity-70 transition-opacity
                hover:opacity-100
              '
              // Kobalte would name it in English otherwise.
              aria-label={labels.close}
            >
              <IconMdiClose class='size-4' />
              <span class='sr-only'>{labels.close}</span>
            </DialogPrimitive.CloseButton>
          </div>
        </Show>
      </DialogPrimitive.Content>
    </DialogPortal>
  );
};

const DialogHeader: Component<ComponentProps<'div'>> = (props) => {
  const rest = omit(props, 'class');
  return (
    <div
      class={cn(
        `
          space-y-1.5
          sm:text-left
          flex flex-col text-center
        `,
        props.class,
      )}
      {...rest}
    />
  );
};

const DialogFooter: Component<ComponentProps<'div'>> = (props) => {
  const rest = omit(props, 'class');
  return (
    <div
      class={cn(
        `
          gap-2
          sm:flex-row sm:justify-end
          flex flex-col-reverse
        `,
        props.class,
      )}
      {...rest}
    />
  );
};

type DialogTitleProps<T extends ValidComponent = 'h2'> =
  DialogPrimitive.DialogTitleProps<T> & {
    class?: string | undefined;
  };

const DialogTitle = <T extends ValidComponent = 'h2'>(
  props: PolymorphicProps<T, DialogTitleProps<T>>,
) => {
  const rest = omit(props as DialogTitleProps, 'class');
  return (
    <DialogPrimitive.Title
      class={cn(
        // The line is as high as the close button beside it.
        'text-lg/6 font-semibold tracking-tight',
        props.class,
      )}
      {...rest}
    />
  );
};

type DialogDescriptionProps<T extends ValidComponent = 'p'> =
  DialogPrimitive.DialogDescriptionProps<T> & {
    class?: string | undefined;
  };

const DialogDescription = <T extends ValidComponent = 'p'>(
  props: PolymorphicProps<T, DialogDescriptionProps<T>>,
) => {
  const rest = omit(props as DialogDescriptionProps, 'class');
  return (
    <DialogPrimitive.Description
      class={cn('text-sm text-muted-foreground', props.class)}
      {...rest}
    />
  );
};

export type {
  DialogOverlayProps,
  DialogContentProps,
  DialogTitleProps,
  DialogDescriptionProps,
};

export {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
};
