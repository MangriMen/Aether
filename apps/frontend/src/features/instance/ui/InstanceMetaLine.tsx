import type { Component } from 'solid-js';

import { MOD_LOADER_NAMES } from '@/features/minecraft';
import { formatPlayedHours, formatRelativeTime } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';

import type { Instance } from '../model/instance';

import { getInstanceState } from '../model/instanceState';
import { useRunningInstancesContext } from '../model/runningInstancesContext';

export type InstanceMetaLineProps = { instance: Instance };

/** What the instance is, what goes on with it or when it was played, and for how long. */
export const InstanceMetaLine: Component<InstanceMetaLineProps> = (props) => {
  const [{ t, locale }] = useTranslation();
  const [, { get }] = useRunningInstancesContext();

  const when = () => {
    const state = getInstanceState(
      props.instance.installStage,
      get(props.instance.id),
    );

    if (state === 'notInstalled') {
      return t('instance.notInstalled');
    }

    if (state) {
      return t(`home.hero.${state}`);
    }

    return props.instance.lastPlayed
      ? formatRelativeTime(props.instance.lastPlayed, locale())
      : t('instance.neverPlayed');
  };

  const activity = () =>
    [when(), formatPlayedHours(props.instance.timePlayed, locale())]
      .filter(Boolean)
      .join(' · ');

  return (
    <p class='text-sm text-muted-foreground truncate'>
      {MOD_LOADER_NAMES[props.instance.loader]} {props.instance.gameVersion}
      {' · '}
      {activity()}
    </p>
  );
};
