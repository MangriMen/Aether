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

import type { ProgressEvent } from '../model/progressEvent';

import { useProgressMenuShowActions } from '../lib/useProgressMenuShowActions';
import { getProgressTitle } from '../model/progressCard';
import { useProgressIndex } from '../model/progressStore';
import { summarizeTasks } from '../model/progressTask';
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

  // The instance by its name where the title of the bar says what is being done with it.
  const getName = (task: ProgressEvent) => {
    const { event } = task;

    switch (event.type) {
      case 'minecraft_download':
        return event.instanceName;
      case 'pack_download':
        return event.packName;
      default:
        return getProgressTitle(task, t) ?? '';
    }
  };

  const text = createMemo(() => {
    const current = summary();

    switch (current.type) {
      case 'running':
        return current.task
          ? getName(current.task)
          : (t('progress.tasksCount', { count: current.count }) ?? '');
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

    return current.type === 'running' && current.fraction !== null
      ? Math.round(current.fraction * 100)
      : null;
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
        class='w-80 px-1 py-3'
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <ProgressPopover payloads={payloadValues} />
      </PopoverContent>
    </Popover>
  );
};
