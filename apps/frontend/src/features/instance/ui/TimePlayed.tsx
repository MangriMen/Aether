import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconMdiClock from '~icons/mdi/clock';
import { createMemo, Show, omit } from 'solid-js';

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
  const others = omit(props, 'lastPlayed', 'timePlayed', 'class');

  const [{ t, locale }] = useTranslation();

  const lastPlayedDate = createMemo(() => {
    return props.lastPlayed ? dayjs(props.lastPlayed) : undefined;
  });

  const lastPlayedText = createMemo(() =>
    formatTimePlayedHumanized(props.timePlayed, locale()),
  );

  const lastPlayedDateTitle = createMemo(() => {
    const date = lastPlayedDate();

    return t('instance.lastPlayed', {
      date: date ? formatTime(date) : '',
    });
  });

  return (
    <span
      class={cn('gap-1 mt-auto inline-flex items-center', props.class)}
      {...others}
    >
      <IconMdiClock />
      <Show when={props.lastPlayed} fallback={t('instance.neverPlayed')}>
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
