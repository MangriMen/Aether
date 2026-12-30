import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { JSX, ValidComponent } from '@solidjs/web';

import * as ToastPrimitive from '@kobalte/core/toast';
import { Portal } from '@solidjs/web';
import IconMdiClose from '~icons/mdi/close';
import { Match, Switch, createEffect, flush, omit } from 'solid-js';

import { cn, createMediaQuery } from '@/shared/utils';

import { createToastFocus } from '../lib/createToastFocus';
import { createToastStack } from '../lib/createToastStack';
import { ToastIcon, type ToastVariant } from './ToastIcon';
import { ToastListFrame } from './ToastListFrame';
import { ToastOverflowControls } from './ToastOverflowControls';
import { ToastStackEntry } from './ToastStackEntry';
import { useUiKitLabels } from './UiKitLabels';

const TOAST_DURATION = 6000;
/** A window lower than this has room for one toast only. */
const LOW_WINDOW = '(max-height: 559px)';

// Toasts are shown from anywhere through one store of Kobalte, so there is one stack of them.
const stack = createToastStack();

/** Errors and warnings are about something that did not happen: they wait to be read. */
const needsAttention = (variant: ToastVariant) =>
  variant !== 'default' && variant !== 'success';

type ToastListProps<T extends ValidComponent = 'div'> =
  ToastPrimitive.ToastListProps<T> & {
    class?: string | undefined;
  };

const Toaster = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, ToastListProps<T>>,
) => {
  const others = omit(props as ToastListProps, 'class');
  const labels = useUiKitLabels();
  const isLowWindow = createMediaQuery(LOW_WINDOW);
  const focus = createToastFocus(stack);
  let list: HTMLElement | undefined;
  let scroll: HTMLElement | undefined;

  createEffect(isLowWindow, (low) => {
    stack.setLimit(low ? 1 : 2);
  });

  createEffect(stack.overflows, (overflows) => {
    if (!overflows) {
      stack.collapse();
    }
  });

  // What is new is at the bottom: an expanded list scrolls there.
  createEffect(
    () => Math.max(-1, ...stack.entries().map((entry) => entry.id)),
    () => {
      queueMicrotask(() => {
        if (scroll) {
          scroll.scrollTop = scroll.scrollHeight;
        }
      });
    },
  );

  const find = (id: number) =>
    list?.querySelector<HTMLElement>(`[data-toast-id="${id}"]`);

  const expand = () => {
    const first = stack.foldedIds()[0];
    stack.expand();
    flush();

    if (first !== undefined) {
      find(first)?.focus();
    }
  };

  const closeAll = () => {
    for (const entry of stack.entries()) {
      // One already on its way out was closed or has timed out.
      if (find(entry.id)?.hasAttribute('data-closed')) {
        continue;
      }

      entry.dismiss();
      entry.close();
    }
  };

  // A listener of the list itself: a dialog below listens on the document and would close too.
  const handleEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') {
      return;
    }

    const id = (event.target as Element)
      .closest('[data-toast-id]')
      ?.getAttribute('data-toast-id');
    const entry = stack.entries().find((other) => String(other.id) === id);

    if (entry) {
      event.stopPropagation();
      event.preventDefault();
      entry.dismiss();
      entry.close();
    }
  };

  const setList = (el: HTMLElement) => {
    list = el;
    focus.setList(el);
    el.addEventListener('keydown', handleEscape);
  };

  return (
    <Portal>
      <ToastPrimitive.Region
        limit={Number.POSITIVE_INFINITY}
        duration={TOAST_DURATION}
        // Only with toasts: an empty list with the focus would hold the timers of the next ones.
        hotkey={stack.entries().length > 0 ? ['F8'] : []}
        translations={{
          notifications: () => `${labels.notifications} (F8)`,
        }}
      >
        <ToastPrimitive.List
          as={ToastListFrame}
          ref={setList}
          onFocusIn={focus.onFocusIn}
          onFocusOut={focus.onFocusOut}
          onPointerDown={focus.onPointerDown}
          onKeyDown={focus.onKeyDown}
          expanded={stack.overflows() && stack.foldedIds().length === 0}
          scrollRef={(el: HTMLDivElement) => (scroll = el)}
          controls={
            stack.overflows() && (
              <ToastOverflowControls
                foldedCount={stack.foldedIds().length}
                onExpand={expand}
                onCloseAll={closeAll}
              />
            )
          }
          class={cn(
            `
              group/toasts right-0 bottom-0 gap-1
              max-h-[calc(100vh-var(--spacing-titlebar))] w-[min(--spacing(103),100%)]
              pointer-events-none fixed z-100 flex flex-col outline-none
            `,
            props.class,
          )}
          {...others}
        />
      </ToastPrimitive.Region>
    </Portal>
  );
};

type ToastRootProps<T extends ValidComponent = 'div'> =
  ToastPrimitive.ToastRootProps<T> & {
    class?: string | undefined;
    variant?: ToastVariant | undefined;
    /** Called when the user closes the toast through the list: Escape or "Close all". */
    onDismiss?: (() => void) | undefined;
    children?: JSX.Element;
  };

const Toast = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, ToastRootProps<T>>,
) => {
  const others = omit(
    props as ToastRootProps,
    'class',
    'variant',
    'persistent',
    'priority',
    'onDismiss',
    'children',
  );
  const variant = () => (props as ToastRootProps).variant ?? 'default';

  return (
    <ToastPrimitive.Root
      data-toast-id={(props as ToastRootProps).toastId}
      hidden={stack.foldedIds().includes((props as ToastRootProps).toastId)}
      persistent={
        (props as ToastRootProps).persistent ?? needsAttention(variant())
      }
      priority={
        (props as ToastRootProps).priority ??
        (needsAttention(variant()) ? 'high' : 'low')
      }
      class={cn(
        `
          gap-3 rounded-lg bg-popover py-3 pr-2 pl-3.5 text-popover-foreground
          shadow-lg
          focus-visible:ring-ring
          data-closed:animate-out data-closed:fade-out-80
          data-closed:slide-out-to-right-full
          data-opened:animate-in data-opened:slide-in-from-bottom-full
          data-[swipe=cancel]:translate-x-0
          data-[swipe=end]:animate-out
          pointer-events-auto relative grid w-full shrink-0
          grid-cols-[1.25rem_minmax(0,1fr)_2rem] items-start border
          transition-[translate,transform,opacity]
          focus-visible:ring-2 focus-visible:outline-none
          focus-visible:ring-inset
          data-[swipe=end]:translate-x-(--kb-toast-swipe-end-x)
          data-[swipe=move]:translate-x-(--kb-toast-swipe-move-x)
          data-[swipe=move]:transition-none
        `,
        (props as ToastRootProps).class,
      )}
      {...others}
    >
      <ToastStackEntry
        stack={stack}
        toastId={(props as ToastRootProps).toastId}
        onDismiss={(props as ToastRootProps).onDismiss}
      />
      <ToastIcon variant={variant()} />
      {(props as ToastRootProps).children}
    </ToastPrimitive.Root>
  );
};

type ToastCloseButtonProps<T extends ValidComponent = 'button'> =
  ToastPrimitive.ToastCloseButtonProps<T> & { class?: string | undefined };

const ToastClose = <T extends ValidComponent = 'button'>(
  props: PolymorphicProps<T, ToastCloseButtonProps<T>>,
) => {
  const others = omit(props as ToastCloseButtonProps, 'class');
  const labels = useUiKitLabels();
  return (
    <ToastPrimitive.CloseButton
      aria-label={labels.close}
      class={cn(
        `
          -mt-1.5 size-8 rounded-md text-muted-foreground
          hover:bg-accent/hover hover:text-foreground
          focus-visible:ring-ring
          col-start-3 row-start-1 inline-flex items-center justify-center
          focus-visible:ring-2 focus-visible:outline-none
          focus-visible:ring-inset
        `,
        props.class,
      )}
      {...others}
    >
      <IconMdiClose class='size-4' />
    </ToastPrimitive.CloseButton>
  );
};

type ToastTitleProps<T extends ValidComponent = 'div'> =
  ToastPrimitive.ToastTitleProps<T> & {
    class?: string | undefined;
  };

const ToastTitle = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, ToastTitleProps<T>>,
) => {
  const others = omit(props as ToastTitleProps, 'class');
  return (
    <ToastPrimitive.Title
      class={cn('text-sm font-semibold wrap-break-word', props.class)}
      {...others}
    />
  );
};

type ToastDescriptionProps<T extends ValidComponent = 'div'> =
  ToastPrimitive.ToastDescriptionProps<T> & { class?: string | undefined };

const ToastDescription = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, ToastDescriptionProps<T>>,
) => {
  const others = omit(props as ToastDescriptionProps, 'class');
  return (
    <ToastPrimitive.Description
      class={cn(
        'text-sm [word-break:break-word] text-muted-foreground',
        props.class,
      )}
      {...others}
    />
  );
};

/** A function is read while the toast renders, so the text follows what it reads. */
type ToastSlot = JSX.Element | (() => JSX.Element);

const readSlot = (slot: ToastSlot) =>
  typeof slot === 'function' ? slot() : slot;

interface ShowToastParams {
  title?: ToastSlot;
  description?: ToastSlot;
  variant?: ToastVariant;
  duration?: number;
  /** Stays until closed. Errors and warnings do unless told otherwise. */
  persistent?: boolean;
  /**
   * Something the user can do about the toast, shown under the description. A function is
   * called while the toast renders, so what it creates is owned by the toast and cleaned up with it.
   */
  action?: ToastSlot;
  /**
   * Called when the user closes the toast: the close button, "Close all", a swipe or Escape.
   * Not called when it times out or is closed by `closeToast`.
   */
  onDismiss?: () => void;
}

function showToast(props: ShowToastParams) {
  return ToastPrimitive.toaster.show((data) => (
    <Toast
      toastId={data.toastId}
      variant={props.variant}
      duration={props.duration}
      persistent={props.persistent}
      onDismiss={() => props.onDismiss?.()}
      onSwipeEnd={() => props.onDismiss?.()}
      onEscapeKeyDown={() => props.onDismiss?.()}
    >
      <div class='gap-1 min-w-0 grid'>
        {props.title && <ToastTitle>{readSlot(props.title)}</ToastTitle>}
        {props.description && (
          <ToastDescription>{readSlot(props.description)}</ToastDescription>
        )}
        {readSlot(props.action)}
      </div>
      <ToastClose onClick={() => props.onDismiss?.()} />
    </Toast>
  ));
}

function showToastPromise<T, U>(
  promise: Promise<T> | (() => Promise<T>),
  options: {
    loading?: JSX.Element;
    success?: (data: T) => JSX.Element;
    error?: (error: U) => JSX.Element;
    duration?: number;
  },
) {
  const variant: { [key in ToastPrimitive.ToastPromiseState]: ToastVariant } = {
    pending: 'default',
    fulfilled: 'success',
    rejected: 'error',
  };
  return ToastPrimitive.toaster.promise<T, U>(promise, (props) => (
    <Toast
      toastId={props.toastId}
      variant={variant[props.state]}
      duration={options.duration}
    >
      <div class='text-sm min-w-0'>
        <Switch>
          <Match when={props.state === 'pending'}>{options.loading}</Match>
          <Match when={props.state === 'fulfilled'}>
            {options.success?.(props.data!)}
          </Match>
          <Match when={props.state === 'rejected'}>
            {options.error?.(props.error!)}
          </Match>
        </Switch>
      </div>
    </Toast>
  ));
}

function closeToast(id: number) {
  return ToastPrimitive.toaster.dismiss(id);
}

export type { ShowToastParams };

export {
  Toaster,
  Toast,
  ToastClose,
  ToastTitle,
  ToastDescription,
  showToast,
  showToastPromise,
  closeToast,
};
