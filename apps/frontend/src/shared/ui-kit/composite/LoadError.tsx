import type { ComponentProps } from '@solidjs/web';

import IconMdiAlertCircleOutline from '~icons/mdi/alert-circle-outline';
import { Show, type Component, omit } from 'solid-js';

import { cn } from '@/shared/utils';

import { Button } from '../primitives/Button';
import { useUiKitLabels } from '../primitives/UiKitLabels';

export type LoadErrorProps = Omit<ComponentProps<'div'>, 'children'> & {
  /** Without it, the generic "failed to load" of the ui-kit labels. */
  message?: string;
  retryLabel?: string;
  /** Adds the retry button. */
  onRetry?: () => void;
  /** A retry is under way: the button is busy and takes no clicks. */
  retrying?: boolean;
  /** `block` is centered, for an area that holds nothing else; `inline` is a row among content. */
  variant?: 'block' | 'inline';
};

/** Replacement for content that failed to load, with an optional retry. */
export const LoadError: Component<LoadErrorProps> = (props) => {
  const others = omit(
    props,
    'message',
    'retryLabel',
    'onRetry',
    'retrying',
    'variant',
    'class',
  );

  const labels = useUiKitLabels();
  const message = () => props.message ?? labels.loadFailed;

  const retry = () => (
    <Show when={props.onRetry}>
      <Button
        variant='secondary'
        size={props.variant === 'inline' ? 'sm' : 'default'}
        class={props.variant === 'inline' ? 'shrink-0' : undefined}
        loading={props.retrying}
        onClick={() => props.onRetry?.()}
      >
        {props.retryLabel ?? labels.retry}
      </Button>
    </Show>
  );

  return (
    <Show
      when={props.variant === 'inline'}
      fallback={
        <div
          role='alert'
          class={cn(
            'gap-2 flex flex-col items-center text-center',
            props.class,
          )}
          {...others}
        >
          <p class='text-sm text-destructive'>{message()}</p>
          {retry()}
        </div>
      }
    >
      <div
        role='alert'
        class={cn(
          `
            gap-3 rounded-md border-destructive/40 bg-destructive/10 px-3 py-2
            flex items-center border
          `,
          props.class,
        )}
        {...others}
      >
        <IconMdiAlertCircleOutline class='size-5 text-destructive shrink-0' />
        <p class='text-sm grow'>{message()}</p>
        {retry()}
      </div>
    </Show>
  );
};
