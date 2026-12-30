import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconClose from '~icons/mdi/close';
import { createMemo, Show, omit } from 'solid-js';

import { formatBytes } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import {
  CombinedTooltip,
  IconButton,
  Progress,
  useIsOverflow,
} from '@/shared/ui-kit';
import { cn, isNil } from '@/shared/utils';

import type { ProgressEvent } from '../model/progressEvent';

import { cancelProgress } from '../api/cancelProgress';
import { formatProgressBytes } from '../model/progressBytes';
import {
  getCancelLabel,
  getProgressMessage,
  getProgressTitle,
  hasProgressPercent,
  isProgressError,
} from '../model/progressCard';
import { useProgressIndex } from '../model/progressStore';
import { getShownFraction } from '../model/progressTask';

export type ProgressCardProps = ComponentProps<'div'> & {
  payload: ProgressEvent;
  /** `sm` is a tight single-row variant for nested bars. */
  size?: 'default' | 'sm';
};

export const ProgressCard: Component<ProgressCardProps> = (props) => {
  const others = omit(props, 'payload', 'size', 'class');

  const [{ t, locale }] = useTranslation();

  const index = useProgressIndex();

  const value = createMemo(() => getShownFraction(index(), props.payload));

  const title = createMemo(() => getProgressTitle(props.payload, t));

  const message = createMemo(() => getProgressMessage(props.payload, t));

  const isError = createMemo(() => isProgressError(props.payload));

  const [isTitleOverflowed, titleRef, updateTitleOverflow] = useIsOverflow();

  const percentStr = createMemo(() => `${Math.round(value() * 100)}%`);

  const showsPercent = createMemo(() => hasProgressPercent(props.payload));

  const bytesStr = createMemo(() =>
    formatProgressBytes(props.payload, {
      formatSize: (bytes) => formatBytes(bytes, locale()),
      // A fixed fraction keeps the speed from jumping between "3 MB/s" and "3.1 MB/s".
      formatSpeed: (speed) =>
        t('events.perSecond', {
          size: formatBytes(speed, locale(), { fractionDigits: 1 }),
        }) ?? '',
    }),
  );

  const isSmall = () => props.size === 'sm';

  // Shown while the work runs; it stays, disabled, once the work can no longer stop.
  const cancelState = createMemo(() =>
    props.payload.status.type === 'running' ? props.payload.cancel : null,
  );

  const cancelLabel = createMemo(() => getCancelLabel(cancelState(), t));

  // A compact bar that is over drops its track and fades, so it stays in its place as a line.
  const isSettled = createMemo(
    () =>
      isSmall() &&
      (props.payload.status.type === 'done' ||
        props.payload.status.type === 'cancelled'),
  );

  // Compact cards only spend a line on what needs attention.
  const showMessage = createMemo(
    () =>
      !isSmall() ||
      isError() ||
      props.payload.status.type === 'cancelled' ||
      !isNil(props.payload.mirrorOf),
  );

  return (
    <div
      class={cn(
        'flex flex-col',
        {
          'gap-1': isSmall(),
          'gap-2': !isSmall(),
          'opacity-60': isSettled(),
        },
        props.class,
      )}
      role='group'
      aria-label={title() ?? undefined}
      {...others}
    >
      <div class='gap-4 flex items-center justify-between'>
        <CombinedTooltip
          label={title() ?? ''}
          as='span'
          ref={titleRef}
          onPointerEnter={updateTitleOverflow}
          disableTooltip={!isTitleOverflowed()}
          class={cn('truncate', {
            'text-sm': isSmall(),
            'font-bold': !isSmall(),
          })}
        >
          {title()}
        </CombinedTooltip>
        <span
          class={cn(
            'text-muted-foreground gap-2 flex shrink-0 items-center tabular-nums',
            { 'text-xs': isSmall() },
          )}
        >
          <Show when={isSmall() && bytesStr()}>
            <span>{bytesStr()}</span>
          </Show>
          <Show when={showsPercent()}>{percentStr()}</Show>
          <Show when={cancelState()}>
            {(state) => (
              <CombinedTooltip
                label={cancelLabel() ?? ''}
                aria-label={cancelLabel() ?? ''}
                as={IconButton}
                variant='ghost'
                size='sm'
                icon={IconClose}
                loading={state() === 'requested'}
                disabled={state() !== 'open'}
                onClick={() => cancelProgress(props.payload.progressBarId)}
              />
            )}
          </Show>
        </span>
      </div>

      <Show when={!isSettled()}>
        <Progress
          class={cn({ '[&>div]:h-1': isSmall() })}
          variant={isError() ? 'error' : undefined}
          value={value()}
          minValue={0}
          maxValue={1}
        />
      </Show>

      <Show when={showMessage() || (!isSmall() && bytesStr())}>
        <div class='gap-4 flex items-center justify-between'>
          <span
            class={cn('text-sm min-w-0 truncate', {
              'text-destructive-soft-foreground':
                props.payload.status.type === 'failed',
              'text-muted-foreground': props.payload.status.type !== 'failed',
            })}
          >
            <Show when={showMessage()}>{message()}</Show>
          </span>
          <Show when={!isSmall() && bytesStr()}>
            <span class='text-sm text-muted-foreground shrink-0 tabular-nums'>
              {bytesStr()}
            </span>
          </Show>
        </div>
      </Show>
    </div>
  );
};
