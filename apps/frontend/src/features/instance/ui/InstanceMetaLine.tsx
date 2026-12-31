import { Show, type Component } from 'solid-js';

import { MOD_LOADER_NAMES } from '@/features/minecraft';
import { formatPlayedHours, formatRelativeTime } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import type { Instance } from '../model/instance';

import { getInstanceState } from '../model/instanceState';
import { useRunningInstancesContext } from '../model/runningInstancesContext';

export type InstanceMetaLineProps = {
  instance: Instance;
  /** In two lines: what it is, and under it the rest. */
  isSplit?: boolean;
  class?: string;
};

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

  const what = () =>
    `${MOD_LOADER_NAMES[props.instance.loader]} ${props.instance.gameVersion}`;

  return (
    <p class={cn('text-sm text-muted-foreground truncate', props.class)}>
      <Show
        when={props.isSplit}
        fallback={
          <>
            {MOD_LOADER_NAMES[props.instance.loader]}{' '}
            {props.instance.gameVersion}
            {' · '}
            {activity()}
          </>
        }
      >
        <span class='block truncate'>{what()}</span>
        <span class='block truncate'>{activity()}</span>
      </Show>
    </p>
  );
};
