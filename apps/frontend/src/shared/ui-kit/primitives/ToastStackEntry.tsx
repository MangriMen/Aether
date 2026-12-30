import type { Component } from 'solid-js';

import { useToastContext } from '@kobalte/core/toast';
import { onSettled, untrack } from 'solid-js';

import type { ToastStack } from '../lib/createToastStack';

export interface ToastStackEntryProps {
  stack: ToastStack;
  toastId: number;
  urgent: boolean;
  onDismiss?: (() => void) | undefined;
}

/** Keeps a mounted toast in the stack. Draws nothing: it only has to sit inside the toast. */
export const ToastStackEntry: Component<ToastStackEntryProps> = (props) => {
  const context = useToastContext();
  const entry = untrack(() => ({
    id: props.toastId,
    urgent: props.urgent,
    close: context.close,
    dismiss: () => props.onDismiss?.(),
  }));

  onSettled(() => {
    const stack = untrack(() => props.stack);
    stack.add(entry);

    return () => stack.remove(entry);
  });

  return null;
};
