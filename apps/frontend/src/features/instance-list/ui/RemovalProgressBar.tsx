import type { Component } from 'solid-js';

import type { RemovalProgress } from '@/features/instance';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useToastLift } from '../lib/useToastLift';
import {
  BOTTOM_BAR_CLASS,
  BOTTOM_BAR_PLACE_CLASS,
} from '../model/bottomBarClass';

export type RemovalProgressBarProps = {
  ref?: (element: HTMLDivElement) => void;
  progress: RemovalProgress;
  /** What is said of the progress, here and to a screen reader. */
  summary: string;
  onStop: () => void;
};

/** In the place of the selection bar while the selected instances are removed. */
export const RemovalProgressBar: Component<RemovalProgressBarProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  useToastLift();

  return (
    <div class={BOTTOM_BAR_PLACE_CLASS}>
      <div
        ref={(element: HTMLDivElement) => props.ref?.(element)}
        role='group'
        aria-label={t('home.selection.progressLabel')}
        class={BOTTOM_BAR_CLASS}
      >
        <span class='mr-1 font-medium tabular-nums'>{props.summary}</span>
        {/* Not `disabled` once pressed: the focus would be lost with it. */}
        <Button
          data-removal-stop=''
          variant='secondary'
          size='sm'
          class={cn({ 'opacity-50': props.progress.isStopping })}
          aria-disabled={props.progress.isStopping ? 'true' : undefined}
          onClick={() => props.onStop()}
          // The Enter that said "Delete" may still be held as the focus comes here.
          onKeyDown={(event: KeyboardEvent) => {
            if (event.repeat) {
              event.preventDefault();
            }
          }}
        >
          {t('home.selection.stop')}
        </Button>
      </div>
    </div>
  );
};
