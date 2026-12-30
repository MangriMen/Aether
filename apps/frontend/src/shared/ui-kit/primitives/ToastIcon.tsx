import type { Component } from 'solid-js';

import { Dynamic } from '@solidjs/web';
import IconMdiAlertCircleOutline from '~icons/mdi/alert-circle-outline';
import IconMdiAlertOutline from '~icons/mdi/alert-outline';
import IconMdiCheckCircleOutline from '~icons/mdi/check-circle-outline';
import IconMdiInformationOutline from '~icons/mdi/information-outline';

import { cn } from '@/shared/utils';

export type ToastVariant =
  | 'default'
  | 'destructive'
  | 'success'
  | 'warning'
  | 'error';

const failure = {
  icon: IconMdiAlertCircleOutline,
  color: 'text-destructive-soft-foreground',
};

const ICONS: Record<ToastVariant, typeof failure> = {
  default: { icon: IconMdiInformationOutline, color: 'text-info' },
  success: {
    icon: IconMdiCheckCircleOutline,
    color: 'text-success-soft-foreground',
  },
  warning: {
    icon: IconMdiAlertOutline,
    color: 'text-warning-soft-foreground',
  },
  destructive: failure,
  error: failure,
};

/** The only colored part of a toast. */
export const ToastIcon: Component<{ variant: ToastVariant }> = (props) => (
  <span
    class={cn(
      'flex h-5 items-center justify-center',
      ICONS[props.variant].color,
    )}
    aria-hidden='true'
  >
    <Dynamic component={ICONS[props.variant].icon} class='size-5' />
  </span>
);
