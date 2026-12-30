import { createMemo, type Accessor } from 'solid-js';

import { useTranslation } from '@/shared/i18n';

import type { ProgressEvent } from '../model/progressEvent';
import type { ProgressIndex } from '../model/progressTree';

import { getProgressName } from '../model/progressCard';
import { getTaskFraction, summarizeTasks } from '../model/progressTask';
import {
  getFailedCount,
  getNamedTask,
  getTaskCount,
  trackFailures,
  type Failures,
} from '../model/taskIndicator';
import { useFinishedCollapse } from './useFinishedCollapse';
import { useSteadyLabel } from './useSteadyLabel';

/** What the button of the tasks says and how it looks. */
export const useTaskIndicator = (index: Accessor<ProgressIndex>) => {
  const [{ t }] = useTranslation();

  const summary = createMemo(() => summarizeTasks(index()));
  const named = createMemo<ProgressEvent | undefined>((previous) =>
    getNamedTask(summary(), previous?.progressBarId),
  );

  const failedCount = () => getFailedCount(summary());
  const errorsCount = () =>
    t('progress.errorsCount', { count: failedCount() }) ?? '';

  const text = createMemo(() => {
    if (summary().type === 'cancelled') {
      return t('events.cancelled') ?? '';
    }

    const task = named();

    if (task) {
      return getProgressName(task, t);
    }

    return summary().type === 'failed' ? errorsCount() : '';
  });

  const finished = createMemo(() => {
    const { type } = summary();

    return type === 'none' || type === 'running' ? null : type;
  });
  const failures = createMemo<Failures>((previous) =>
    trackFailures(summary(), previous),
  );
  // A new failure brings the line back though the end stays the same. A memo, so that
  // nothing but another end or round restarts the time of the line.
  const lineKey = createMemo(() => {
    const end = finished();

    return end && `${end}:${failures().round}`;
  });
  const isCollapsed = useFinishedCollapse(lineKey);

  const percent = createMemo(() => {
    const task = summary().type === 'running' ? named() : undefined;
    const fraction = task ? getTaskFraction(index(), task) : null;

    return fraction === null ? null : Math.round(fraction * 100);
  });

  const count = () => getTaskCount(summary());
  const isDoneLine = () => finished() === 'done' && !isCollapsed();

  const details = (): (string | null)[] => {
    if (isCollapsed()) {
      if (finished() === 'failed') {
        return [errorsCount()];
      }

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
      // Said aloud, so that the colour and the sign are not the only news of an error. The line
      // of several errors says it already.
      named() && failedCount() > 0 ? errorsCount() : null,
    ];
  };

  const label = () => {
    const name = t('progress.ongoingTasks') ?? '';
    const parts = details().filter(Boolean).join(', ');

    return parts ? `${name}: ${parts}` : name;
  };

  // All that the label says but the percent.
  const steady = useSteadyLabel(label, () =>
    [
      text(),
      count(),
      finished(),
      isCollapsed(),
      failedCount(),
      percent() === null,
    ].join('\n'),
  );

  return {
    text,
    percent,
    count,
    label,
    ...steady,
    finished,
    isCollapsed,
    isDoneLine,
    isFailed: () => finished() === 'failed',
    isEmpty: () => summary().type === 'none',
    hasError: () => failedCount() > 0,
  };
};
