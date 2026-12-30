import type { Component } from 'solid-js';

import { createMemo, Show } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

import {
  clearFinishedProgress,
  useProgressIndex,
} from '../model/progressStore';
import { getFinishedRoots } from '../model/progressTree';

/** There only while there is something to clear. */
export const ClearFinishedButton: Component<{ class?: string }> = (props) => {
  const [{ t }] = useTranslation();

  const index = useProgressIndex();
  const hasFinished = createMemo(() => getFinishedRoots(index()).length > 0);

  return (
    <Show when={hasFinished()}>
      <Button
        class={props.class}
        variant='ghost'
        size='sm'
        onClick={(e: MouseEvent & { currentTarget: HTMLElement }) => {
          // The button goes with the last finished task.
          e.currentTarget.closest<HTMLElement>('[role="dialog"]')?.focus();
          clearFinishedProgress();
        }}
      >
        {t('events.clearFinished')}
      </Button>
    </Show>
  );
};
