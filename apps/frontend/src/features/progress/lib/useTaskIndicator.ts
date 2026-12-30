import { createMemo, createSignal, type Accessor } from 'solid-js';

import { useTranslation } from '@/shared/i18n';

import type { ProgressEvent } from '../model/progressEvent';
import type { ProgressIndex } from '../model/progressTree';

import { getProgressName } from '../model/progressCard';
import { getTaskFraction, summarizeTasks } from '../model/progressTask';
import {
  getNamedTask,
  getTaskCount,
  hasTaskError,
} from '../model/taskIndicator';
import { useFinishedCollapse } from './useFinishedCollapse';

/** What the button of the tasks says and how it looks. */
export const useTaskIndicator = (index: Accessor<ProgressIndex>) => {
  const [{ t }] = useTranslation();

  const summary = createMemo(() => summarizeTasks(index()));
  const named = createMemo<ProgressEvent | undefined>((previous) =>
    getNamedTask(summary(), previous?.progressBarId),
  );

  const text = createMemo(() => {
    const current = summary();

    if (current.type === 'failed') {
      return t('progress.errorsCount', { count: current.count }) ?? '';
    }

    if (current.type === 'cancelled') {
      return t('events.cancelled') ?? '';
    }

    const task = named();

    return task ? getProgressName(task, t) : '';
  });

  const finished = createMemo(() => {
    const { type } = summary();

    return type === 'done' || type === 'cancelled' ? type : null;
  });
  const isCollapsed = useFinishedCollapse(finished);

  const percent = createMemo(() => {
    const task = summary().type === 'running' ? named() : undefined;
    const fraction = task ? getTaskFraction(index(), task) : null;

    return fraction === null ? null : Math.round(fraction * 100);
  });

  const count = () => getTaskCount(summary());
  const isDoneLine = () => finished() === 'done' && !isCollapsed();

  const details = (): (string | null)[] => {
    if (isCollapsed()) {
      const end =
        finished() === 'done' ? t('progress.done') : t('events.cancelled');

      return [end ?? '', String(count())];
    }

    const more = summary().type === 'running' ? count() - 1 : 0;

    return [
      text(),
      isDoneLine() ? (t('progress.done') ?? '') : null,
      percent() === null ? null : `${percent()}%`,
      more > 0 ? `+${more}` : null,
    ];
  };

  const label = () => {
    const name = t('progress.ongoingTasks') ?? '';
    const parts = details().filter(Boolean).join(', ');

    return parts ? `${name}: ${parts}` : name;
  };

  // A screen reader reads the new name of a focused button: under focus the percent stands
  // still until anything else about the tasks changes.
  const [isFocused, setIsFocused] = createSignal(false);
  const spoken = createMemo<{ key: string; label: string }>((previous) => {
    const key = [
      text(),
      count(),
      finished(),
      isCollapsed(),
      hasTaskError(summary()),
      percent() === null,
    ].join('\n');

    return isFocused() && previous?.key === key
      ? previous
      : { key, label: label() };
  });

  return {
    text,
    percent,
    count,
    label,
    spokenLabel: () => spoken().label,
    setIsFocused,
    finished,
    isCollapsed,
    isDoneLine,
    isEmpty: () => summary().type === 'none',
    hasError: () => hasTaskError(summary()),
  };
};
