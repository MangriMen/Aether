import type { Component } from 'solid-js';

import { formatPlayedHours, formatRelativeTime } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';

import {
  INSTANCE_ROW_DATE_CLASS,
  INSTANCE_ROW_HOURS_CLASS,
} from '../model/instanceCardClass';

export type InstanceRowActivityProps = {
  lastPlayed: string | null | undefined;
  timePlayed: number;
};

/** The two columns of a row about the play: when it was, and how long in all. */
export const InstanceRowActivity: Component<InstanceRowActivityProps> = (
  props,
) => {
  const [{ t, locale }] = useTranslation();

  return (
    <>
      <span class={INSTANCE_ROW_DATE_CLASS}>
        {props.lastPlayed
          ? formatRelativeTime(props.lastPlayed, locale())
          : t('home.filters.played.never')}
      </span>
      <span class={INSTANCE_ROW_HOURS_CLASS}>
        {formatPlayedHours(props.timePlayed, locale())}
      </span>
    </>
  );
};
