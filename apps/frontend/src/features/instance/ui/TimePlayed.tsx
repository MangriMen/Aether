import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconMdiClock from '~icons/mdi/clock';
import { createMemo, Show, splitProps } from 'solid-js';

import { dayjs, formatTime } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { formatTimePlayedHumanized } from '../model/formatTimePlayed';

export type LastPlayedDateProps = ComponentProps<'span'> & {
  lastPlayed: string | undefined;
  timePlayed: number;
};

export const TimePlayed: Component<LastPlayedDateProps> = (props) => {
  const [local, others] = splitProps(props, [
    'lastPlayed',
    'timePlayed',
    'class',
  ]);

  const [{ t }] = useTranslation();

  const lastPlayedDate = createMemo(() => {
    return local.lastPlayed ? dayjs(local.lastPlayed) : undefined;
  });

  const lastPlayedText = createMemo(() =>
    formatTimePlayedHumanized(local.timePlayed),
  );

  const lastPlayedDateTitle = createMemo(() => {
    const date = lastPlayedDate();

    return t('instance.lastPlayed', {
      date: date ? formatTime(date) : '',
    });
  });

  return (
    <span
      class={cn('gap-1 mt-auto inline-flex items-center', local.class)}
      {...others}
    >
      <IconMdiClock />
      <Show when={local.lastPlayed} fallback={t('instance.neverPlayed')}>
        <CombinedTooltip
          as='span'
          label={lastPlayedDateTitle()}
          class='gap-1 mt-auto inline-flex items-center capitalize'
        >
          {lastPlayedText()}
        </CombinedTooltip>
      </Show>
    </span>
  );
};
