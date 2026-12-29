import type { Component } from 'solid-js';

import { formatPlayedHours, formatRelativeTime } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';

import type { Instance } from '../model/instance';

import {
  INSTANCE_ROW_DATE_CLASS,
  INSTANCE_ROW_HOURS_CLASS,
} from '../model/instanceCardClass';

export type InstanceRowActivityProps = {
  installStage: Instance['installStage'];
  lastPlayed: string | null | undefined;
  timePlayed: number;
};

/** The two columns of a row about the play: when it was, and how long in all. */
export const InstanceRowActivity: Component<InstanceRowActivityProps> = (
  props,
) => {
  const [{ t, locale }] = useTranslation();

  // What cannot be played says so in place of when it was.
  const when = () => {
    if (props.installStage === 'not_installed') {
      return t('instance.notInstalled');
    }

    return props.lastPlayed
      ? formatRelativeTime(props.lastPlayed, locale())
      : t('home.filters.played.never');
  };

  return (
    <>
      <span class={INSTANCE_ROW_DATE_CLASS}>{when()}</span>
      <span class={INSTANCE_ROW_HOURS_CLASS}>
        {formatPlayedHours(props.timePlayed, locale())}
      </span>
    </>
  );
};
