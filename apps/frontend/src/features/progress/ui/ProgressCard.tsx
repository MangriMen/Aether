import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, Show, omit } from 'solid-js';

import { formatBytes } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, Progress, useIsOverflow } from '@/shared/ui-kit';
import { cn, isNil } from '@/shared/utils';

import type { ProgressEvent } from '../model/progressEvent';

import { formatProgressBytes } from '../model/progressBytes';
import {
  getProgressMessage,
  getProgressName,
  getProgressPlace,
  getProgressTitle,
  hasProgressPercent,
  isProgressError,
} from '../model/progressCard';
import { useProgressIndex } from '../model/progressStore';
import { getShownFraction } from '../model/progressTask';
import { isTaskHeldByGame } from '../model/taskRetry';
import { ProgressNote } from './ProgressNote';
import { TaskActions } from './TaskActions';

export type ProgressCardProps = ComponentProps<'div'> & {
  payload: ProgressEvent;
  /** `sm` is a tighter row for a part of a task. */
  size?: 'default' | 'sm';
};

/** A row of the tasks. Nothing in it is announced as it moves on. */
export const ProgressCard: Component<ProgressCardProps> = (props) => {
  const others = omit(props, 'payload', 'size', 'class');

  const [{ t, locale }] = useTranslation();

  const index = useProgressIndex();

  const value = createMemo(() => getShownFraction(index(), props.payload));

  const isSmall = () => props.size === 'sm';

  // A task goes by its name, a part of it by what is done with it.
  const title = createMemo(() =>
    isSmall()
      ? getProgressTitle(props.payload, t)
      : getProgressName(props.payload, t),
  );

  // In the past tense: the task stays in the list after the game is closed.
  const message = createMemo(() =>
    isTaskHeldByGame(props.payload)
      ? t('events.failedHeldByGame')
      : getProgressMessage(props.payload, t),
  );

  const isRunning = () => props.payload.status.type === 'running';
  const isFailed = () => props.payload.status.type === 'failed';

  const [isTitleOverflowed, titleRef, updateTitleOverflow] = useIsOverflow();

  const showsPercent = createMemo(() => hasProgressPercent(props.payload));

  const bytes = createMemo(() =>
    isRunning()
      ? formatProgressBytes(props.payload, {
          formatSize: (size) => formatBytes(size, locale()),
          // A fixed fraction keeps the speed from jumping between "3 MB/s" and "3.1 MB/s".
          formatSpeed: (speed) =>
            t('events.perSecond', {
              size: formatBytes(speed, locale(), { fractionDigits: 1 }),
            }) ?? '',
        })
      : '',
  );

  // Compact rows only spend a line on what needs attention.
  const showMessage = createMemo(
    () =>
      !isSmall() ||
      isProgressError(props.payload) ||
      props.payload.status.type === 'cancelled' ||
      !isNil(props.payload.mirrorOf),
  );

  return (
    <div
      class={cn('gap-1 flex min-w-0 flex-col', props.class)}
      role='group'
      aria-label={title() ?? undefined}
      {...others}
    >
      <div class='gap-2 min-h-8 flex items-center'>
        <CombinedTooltip
          label={title() ?? ''}
          as='span'
          ref={titleRef}
          onPointerEnter={updateTitleOverflow}
          disableTooltip={!isTitleOverflowed()}
          class={cn('min-w-0 flex-1 truncate', {
            'text-sm': isSmall(),
            'font-medium': !isSmall(),
          })}
        >
          {title()}
        </CombinedTooltip>
        <span class='w-12 text-sm text-muted-foreground shrink-0 text-right tabular-nums'>
          <Show when={isRunning() && showsPercent()}>
            {Math.round(value() * 100)}%
          </Show>
        </span>
        <TaskActions payload={props.payload} />
      </div>

      <Show when={isRunning()}>
        <Progress
          class='pr-10 [&>div]:h-1'
          aria-label={title() ?? undefined}
          variant={isProgressError(props.payload) ? 'error' : undefined}
          value={value()}
          indeterminate={!showsPercent()}
          minValue={0}
          maxValue={1}
        />
      </Show>

      <Show when={showMessage() || bytes()}>
        <div class='gap-2 pr-10 text-sm flex items-start justify-between'>
          <ProgressNote
            message={showMessage() ? message() : undefined}
            place={isSmall() ? undefined : getProgressPlace(props.payload)}
            isFailed={isFailed()}
          />
          <Show when={bytes()}>
            <span class='text-muted-foreground shrink-0 tabular-nums'>
              {bytes()}
            </span>
          </Show>
        </div>
      </Show>
    </div>
  );
};
