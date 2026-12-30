import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconChevronRight from '~icons/mdi/chevron-right';
import { createMemo, For, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useProgressIndex } from '../model/progressStore';
import { getTaskList } from '../model/taskList';
import { ClearFinishedButton } from './ClearFinishedButton';
import { ProgressCard } from './ProgressCard';

export type ProgressPopoverProps = ComponentProps<'div'> & {
  onShowDetails: () => void;
};

/** The short list of the tasks; every file of them is in the window. */
export const ProgressPopover: Component<ProgressPopoverProps> = (props) => {
  const others = omit(props, 'onShowDetails', 'class');

  const [{ t }] = useTranslation();

  const index = useProgressIndex();
  const tasks = createMemo(() => getTaskList(index()));

  return (
    <div class={cn('min-h-0 flex flex-col', props.class)} {...others}>
      <div class='min-h-12 gap-2 px-4 flex items-center justify-between'>
        <span class='font-semibold'>{t('progress.dialogTitle')}</span>
        <ClearFinishedButton class='-mr-2' />
      </div>
      <div class='min-h-0 divide-y overflow-y-auto border-y'>
        <For each={tasks()}>
          {(payload) => (
            <ProgressCard class='py-2 pr-2 pl-4' payload={payload} />
          )}
        </For>
      </div>
      <div class='p-1.5'>
        <Button
          class='w-full justify-between'
          variant='ghost'
          onClick={() => props.onShowDetails()}
        >
          {t('progress.seeDetails')}
          <IconChevronRight />
        </Button>
      </div>
    </div>
  );
};
