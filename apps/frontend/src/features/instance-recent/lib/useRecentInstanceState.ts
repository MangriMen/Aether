import { createMemo } from 'solid-js';

import { useRunningInstancesContext, type Instance } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';

import { getRecentInstanceState } from '../model/recentInstances';

type StatefulRow = {
  instance: Instance;
  installFraction: number | null;
};

/** What goes on with an instance of a row, in marks and in words. */
export const useRecentInstanceState = (props: StatefulRow) => {
  const [{ t }] = useTranslation();
  const [, { get }] = useRunningInstancesContext();

  const state = createMemo(() =>
    getRecentInstanceState(props.instance.installStage, get(props.instance.id)),
  );

  // Read for an install alone: the row then follows its bar.
  const installPercent = createMemo(() => {
    const fraction = state() === 'installing' ? props.installFraction : null;

    return fraction === null ? null : Math.round(fraction * 100);
  });

  const stateText = () => {
    const current = state();

    if (!current) {
      return current;
    }

    const text = t(`navigation.instanceState.${current}`);
    const percent = installPercent();

    return percent === null ? text : `${text} ${percent}%`;
  };

  const label = () => {
    const open = t('navigation.openInstance', { name: props.instance.name });
    const text = stateText();

    return text ? `${open}, ${text}` : open;
  };

  return { state, installPercent, stateText, label };
};
