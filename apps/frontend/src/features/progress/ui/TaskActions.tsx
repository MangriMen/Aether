import type { Component } from 'solid-js';

import IconClose from '~icons/mdi/close';
import { createMemo, Show } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button, CombinedTooltip, IconButton } from '@/shared/ui-kit';

import type { ProgressEvent } from '../model/progressEvent';

import { cancelProgress } from '../api/cancelProgress';
import { getCancelLabel } from '../model/progressCard';
import { removeProgressTask } from '../model/progressStore';
import { findTaskRetry } from '../model/taskRetry';

/** What can be done with a task: run it again, where the interface can, or call it off. */
export const TaskActions: Component<{ payload: ProgressEvent }> = (props) => {
  const [{ t }] = useTranslation();

  const retry = createMemo(() => findTaskRetry(props.payload));

  // Shown while the work runs; it stays, disabled, once the work can no longer stop.
  const cancelState = createMemo(() =>
    props.payload.status.type === 'running' ? props.payload.cancel : null,
  );
  const cancelLabel = createMemo(() => getCancelLabel(cancelState(), t));

  const runAgain = (button: HTMLElement, run: () => void) => {
    // The button goes with its row: the focus stays in the list or the window.
    button.closest<HTMLElement>('[role="dialog"]')?.focus();
    removeProgressTask(props.payload.progressBarId);
    run();
  };

  return (
    <>
      <Show when={retry()}>
        {(run) => (
          <Button
            class='h-8 shrink-0'
            variant='secondary'
            size='sm'
            onClick={(e: MouseEvent & { currentTarget: HTMLElement }) =>
              runAgain(e.currentTarget, run())
            }
          >
            {t('progress.retry')}
          </Button>
        )}
      </Show>
      {/* The place is kept, so that the numbers of the rows stand in one column. */}
      <span class='w-8 flex shrink-0 justify-center'>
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
    </>
  );
};
