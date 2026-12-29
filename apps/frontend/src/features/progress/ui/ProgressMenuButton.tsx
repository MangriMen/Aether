import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconDownload from '~icons/mdi/download';
import { createMemo, createSignal, omit, Show } from 'solid-js';

import type { ButtonProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import {
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useFinishedCollapse } from '../lib/useFinishedCollapse';
import { useProgressMenuShowActions } from '../lib/useProgressMenuShowActions';
import { getProgressName } from '../model/progressCard';
import { useProgressIndex } from '../model/progressStore';
import {
  getTaskFraction,
  summarizeTasks,
  type TaskSummary,
} from '../model/progressTask';
import { ProgressIndicator } from './ProgressIndicator';
import { ProgressPopover } from './ProgressPopover';

export type ProgressMenuButtonProps<T extends ValidComponent = 'button'> =
  PolymorphicProps<T, ButtonProps<T>>;

type Line = { type: TaskSummary['type']; text: string; taskId?: string };

export const ProgressMenuButton: Component<ProgressMenuButtonProps> = (
  props,
) => {
  const others = omit(props, 'class');

  const [{ t }] = useTranslation();
  const index = useProgressIndex();
  const payloadValues = createMemo(() => index().roots);
  const summary = createMemo(() => summarizeTasks(index()));

  const line = createMemo<Line>((previous) => {
    const current = summary();
    const { type } = current;

    switch (current.type) {
      case 'running': {
        const [first] = current.atWork;

        return {
          type,
          text: first ? getProgressName(first, t) : '',
          taskId: first?.progressBarId,
        };
      }

      case 'done': {
        // The task that was named while at work keeps the line when it ends,
        // unless it was cancelled.
        const done = current.tasks.filter(
          (task) => task.status.type === 'done',
        );
        const named =
          done.find((task) => task.progressBarId === previous?.taskId) ??
          done.at(-1);

        return {
          type,
          text: named ? getProgressName(named, t) : '',
          taskId: named?.progressBarId,
        };
      }

      case 'failed':
        return {
          type,
          text: t('progress.errorsCount', { count: current.count }) ?? '',
        };
      case 'cancelled':
        return { type, text: t('events.cancelled') ?? '' };
      case 'none':
        return { type, text: '' };
    }
  });

  const finished = createMemo(() => {
    const { type } = summary();

    return type === 'done' || type === 'cancelled' ? type : null;
  });
  const isCollapsed = useFinishedCollapse(finished);

  const percent = createMemo(() => {
    const current = summary();
    const first = current.type === 'running' ? current.atWork[0] : undefined;
    const fraction = first ? getTaskFraction(index(), first) : null;

    return fraction === null ? null : Math.round(fraction * 100);
  });

  const more = () => {
    const current = summary();

    return current.type === 'running' ? current.atWork.length - 1 : 0;
  };

  const count = () => {
    const current = summary();

    return current.type === 'done' || current.type === 'cancelled'
      ? current.tasks.length
      : 0;
  };

  const hasError = () => {
    const current = summary();

    return (
      current.type === 'failed' ||
      (current.type === 'running' && current.hasError)
    );
  };

  const isDoneLine = () => finished() === 'done' && !isCollapsed();

  const details = (): (string | null)[] => {
    if (isCollapsed()) {
      const end =
        finished() === 'done' ? t('progress.done') : t('events.cancelled');

      return [end ?? '', String(count())];
    }

    return [
      line().text,
      isDoneLine() ? (t('progress.done') ?? '') : null,
      percent() === null ? null : `${percent()}%`,
      more() > 0 ? `+${more()}` : null,
    ];
  };

  const label = () => {
    const name = t('progress.ongoingTasks') ?? '';
    const parts = details().filter(Boolean).join(', ');

    return parts ? `${name}: ${parts}` : name;
  };

  const [isOpen, setIsOpen] = createSignal(false);
  useProgressMenuShowActions(
    index,
    () => setIsOpen(false),
    () => setIsOpen(true),
  );

  return (
    // By the right edge, which stays put when the button folds into the icon.
    <Popover open={isOpen()} onOpenChange={setIsOpen} placement='bottom-end'>
      <PopoverTrigger
        as={Button}
        class={cn(
          'h-7 min-w-0 overflow-hidden',
          isCollapsed()
            ? 'gap-1.5 px-2 shrink-0'
            : 'w-50 gap-2 px-2.5 shrink justify-start',
          isOpen() && 'border-foreground/40',
          summary().type === 'none' && 'hidden',
          props.class,
        )}
        variant={isDoneLine() ? 'success' : 'secondary'}
        aria-label={label()}
        title={isCollapsed() ? label() : line().text}
        {...others}
      >
        <Show
          when={!isCollapsed()}
          fallback={
            <>
              <IconDownload class='shrink-0' />
              <span class='tabular-nums'>{count()}</span>
            </>
          }
        >
          <ProgressIndicator
            text={line().text}
            percent={percent()}
            more={more()}
            hasError={hasError()}
            isDone={isDoneLine()}
          />
        </Show>
      </PopoverTrigger>
      {/* A child, not `as`: in Kobalte 2 the content is a plain `div` that ignores `as`. */}
      <PopoverContent
        // Without tasks the trigger is hidden, and the closing content would
        // jump to the corner of the window, having nothing to hang on.
        class={cn('w-80 px-1 py-3', summary().type === 'none' && 'hidden')}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <ProgressPopover payloads={payloadValues} />
      </PopoverContent>
    </Popover>
  );
};
