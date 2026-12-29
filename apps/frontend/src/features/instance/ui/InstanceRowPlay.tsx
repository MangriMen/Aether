import type { Component } from 'solid-js';

import { formatPlayedHours, formatRelativeTime } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';

export type InstanceRowPlayProps = {
  lastPlayed: string | null | undefined;
  timePlayed: number;
};

/** The two columns of a row about the play: when it was, and how long in all. */
export const InstanceRowPlay: Component<InstanceRowPlayProps> = (props) => {
  const [{ t, locale }] = useTranslation();

  return (
    <>
      <span
        class='
          truncate text-sm text-muted-foreground select-none
          @max-[36rem]/instances:hidden
        '
      >
        {props.lastPlayed
          ? formatRelativeTime(props.lastPlayed, locale())
          : t('home.filters.played.never')}
      </span>
      <span
        class='
          truncate text-sm text-muted-foreground select-none
          @max-[44rem]/instances:hidden
        '
      >
        {formatPlayedHours(props.timePlayed, locale())}
      </span>
    </>
  );
};
