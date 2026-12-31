import type { Component } from 'solid-js';

import IconMdiAlert from '~icons/mdi/alert';

import { useRunningInstancesContext } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';

import { RemovalUnfold } from './RemovalUnfold';

export type RemovalWhileRunningProps = {
  instanceId: string;
};

/**
 * In the question about a removal: the game of the instance runs and may not survive it. Comes
 * and goes with the game while the question is open.
 */
export const RemovalWhileRunning: Component<RemovalWhileRunningProps> = (
  props,
) => {
  const [{ t }] = useTranslation();
  const [, { get }] = useRunningInstancesContext();

  const isRunning = () => get(props.instanceId)?.isRunning === true;

  return (
    <RemovalUnfold isOpen={isRunning()} class='shrink-0'>
      {/* An alert: a polite region is silent about what it holds when it first appears. */}
      <p
        role='alert'
        class='gap-2 pt-4 flex items-start text-base text-warning-soft-foreground'
      >
        <IconMdiAlert class='mt-1 shrink-0' aria-hidden='true' />
        {t('instance.removeWhileRunning')}
      </p>
    </RemovalUnfold>
  );
};
