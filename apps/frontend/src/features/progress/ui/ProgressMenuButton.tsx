import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, createSignal, omit } from 'solid-js';

import type { ButtonProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import {
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useProgressMenuShowActions } from '../lib/useProgressMenuShowActions';
import { getProgressName } from '../model/progressCard';
import { useProgressIndex } from '../model/progressStore';
import { getTasksFraction, summarizeTasks } from '../model/progressTask';
import { ProgressIndicator } from './ProgressIndicator';
import { ProgressPopover } from './ProgressPopover';

export type ProgressMenuButtonProps<T extends ValidComponent = 'button'> =
  PolymorphicProps<T, ButtonProps<T>>;

export const ProgressMenuButton: Component<ProgressMenuButtonProps> = (
  props,
) => {
  const others = omit(props, 'class');

  const [{ t }] = useTranslation();
  const index = useProgressIndex();
  const payloadValues = createMemo(() => index().roots);
  const summary = createMemo(() => summarizeTasks(index()));

  const text = createMemo(() => {
    const current = summary();

    switch (current.type) {
      case 'running': {
        const [task, ...others] = current.atWork;

        return task && !others.length
          ? getProgressName(task, t)
          : (t('progress.tasksCount', { count: current.atWork.length }) ?? '');
      }

      case 'failed':
        return t('progress.errorsCount', { count: current.count }) ?? '';
      case 'cancelled':
        return t('events.cancelled') ?? '';
      case 'done':
        return t('progress.done') ?? '';
      case 'none':
        return '';
    }
  });

  const percent = createMemo(() => {
    const current = summary();

    const fraction =
      current.type === 'running'
        ? getTasksFraction(index(), current.atWork)
        : null;

    return fraction === null ? null : Math.round(fraction * 100);
  });

  const hasError = () => {
    const current = summary();

    return (
      current.type === 'failed' ||
      (current.type === 'running' && current.hasError)
    );
  };

  const label = () => {
    const name = t('progress.ongoingTasks');

    if (!text()) {
      return name;
    }

    const value = percent() === null ? '' : `, ${percent()}%`;

    return `${name}: ${text()}${value}`;
  };

  const [isOpen, setIsOpen] = createSignal(false);
  useProgressMenuShowActions(
    index,
    () => setIsOpen(false),
    () => setIsOpen(true),
  );

  return (
    <Popover open={isOpen()} onOpenChange={setIsOpen}>
      <PopoverTrigger
        as={Button}
        class={cn(
          'h-7 w-50 min-w-0 gap-2 px-2.5 shrink justify-start overflow-hidden',
          isOpen() && 'border-foreground/40',
          summary().type === 'none' && 'hidden',
          props.class,
        )}
        variant='secondary'
        aria-label={label()}
        title={text()}
        {...others}
      >
        <ProgressIndicator
          text={text()}
          percent={percent()}
          hasError={hasError()}
          isDone={summary().type === 'done'}
        />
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
