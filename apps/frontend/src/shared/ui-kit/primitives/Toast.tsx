import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { JSX, ValidComponent } from '@solidjs/web';
import type { VariantProps } from 'class-variance-authority';

import * as ToastPrimitive from '@kobalte/core/toast';
import { Portal } from '@solidjs/web';
import { cva } from 'class-variance-authority';
import { Match, Switch, omit } from 'solid-js';

import { cn } from '@/shared/utils';

import { useUiKitLabels } from './UiKitLabels';

const toastVariants = cva(
  `
    group space-x-4 rounded-md p-4 pr-8 shadow-lg
    data-closed:animate-out data-closed:fade-out-80
    data-closed:slide-out-to-right-full
    data-opened:animate-in data-opened:slide-in-from-top-full
    data-[swipe=cancel]:translate-x-0
    data-[swipe=end]:animate-out
    data-opened:sm:slide-in-from-bottom-full
    pointer-events-auto relative flex w-full items-center justify-between
    overflow-hidden border transition-all
    data-[swipe=end]:translate-x-(--kb-toast-swipe-end-x)
    data-[swipe=move]:translate-x-(--kb-toast-swipe-move-x)
    data-[swipe=move]:transition-none
  `,
  {
    variants: {
      variant: {
        default: 'bg-popover text-foreground border',
        destructive: `
          destructive group border-destructive bg-destructive
          text-destructive-foreground
        `,
        success: 'success bg-success text-success-foreground',
        warning: 'warning bg-warning text-warning-foreground',
        error: 'error bg-error text-error-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);
type ToastVariant = NonNullable<VariantProps<typeof toastVariants>['variant']>;

type ToastListProps<T extends ValidComponent = 'ol'> =
  ToastPrimitive.ToastListProps<T> & {
    class?: string | undefined;
  };

const Toaster = <T extends ValidComponent = 'ol'>(
  props: PolymorphicProps<T, ToastListProps<T>>,
) => {
  const others = omit(props as ToastListProps, 'class');
  const labels = useUiKitLabels();
  return (
    <Portal>
      <ToastPrimitive.Region
        translations={{
          notifications: (hotkey) => `${labels.notifications} (${hotkey})`,
        }}
      >
        <ToastPrimitive.List
          class={cn(
            `
              top-0 gap-2 p-4
              sm:top-auto sm:right-0 sm:bottom-0 sm:max-w-105 sm:flex-col
              fixed z-100 flex max-h-screen w-[calc(100%-48px)] flex-col-reverse
            `,
            props.class,
          )}
          {...others}
        />
      </ToastPrimitive.Region>
    </Portal>
  );
};

type ToastRootProps<T extends ValidComponent = 'li'> =
  ToastPrimitive.ToastRootProps<T> &
    VariantProps<typeof toastVariants> & { class?: string | undefined };

const Toast = <T extends ValidComponent = 'li'>(
  props: PolymorphicProps<T, ToastRootProps<T>>,
) => {
  const others = omit(props as ToastRootProps, 'class', 'variant');
  return (
    <ToastPrimitive.Root
      class={cn(toastVariants({ variant: props.variant }), props.class)}
      {...others}
    />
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
          top-2 right-2 rounded-md p-1 text-foreground/50
          group-[.destructive]:text-destructive-foreground
          group-[.error]:text-error-foreground
          group-[.success]:text-success-foreground
          group-[.warning]:text-warning-foreground
          absolute opacity-0 transition-opacity
          group-hover:opacity-100
          focus:opacity-100 focus:ring-2 focus:outline-none
        `,
        props.class,
      )}
      {...others}
    >
      <svg
        xmlns='http://www.w3.org/2000/svg'
        viewBox='0 0 24 24'
        fill='none'
        stroke='currentColor'
        stroke-width='2'
        stroke-linecap='round'
        stroke-linejoin='round'
        class='size-4'
      >
        <path d='M18 6l-12 12' />
        <path d='M6 6l12 12' />
      </svg>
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
      class={cn('text-sm font-semibold', props.class)}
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
      class={cn('text-sm [word-break:break-word] opacity-90', props.class)}
      {...others}
    />
  );
};

interface ShowToastParams {
  /** A function is read while the toast renders, so the text follows what it reads. */
  title?: JSX.Element | (() => JSX.Element);
  description?: JSX.Element | (() => JSX.Element);
  variant?: ToastVariant;
  duration?: number;
  persistent?: boolean;
  /**
   * Something the user can do about the toast, shown under the description. A function is
   * called while the toast renders, so what it creates is owned by the toast and cleaned up with it.
   */
  action?: JSX.Element | (() => JSX.Element);
  /**
   * Called when the user closes the toast: the close button, a swipe or Escape. Not called when
   * it times out or is closed by `closeToast`.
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
      onSwipeEnd={() => props.onDismiss?.()}
      onEscapeKeyDown={() => props.onDismiss?.()}
    >
      <div class='gap-1 grid w-full'>
        {props.title && (
          <ToastTitle>
            {typeof props.title === 'function' ? props.title() : props.title}
          </ToastTitle>
        )}
        {props.description && (
          <ToastDescription>
            {typeof props.description === 'function'
              ? props.description()
              : props.description}
          </ToastDescription>
        )}
        {typeof props.action === 'function' ? props.action() : props.action}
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
      <Switch>
        <Match when={props.state === 'pending'}>{options.loading}</Match>
        <Match when={props.state === 'fulfilled'}>
          {options.success?.(props.data!)}
        </Match>
        <Match when={props.state === 'rejected'}>
          {options.error?.(props.error!)}
        </Match>
      </Switch>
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
