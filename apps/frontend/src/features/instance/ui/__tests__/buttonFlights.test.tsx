import { describe, expect, it, vi } from 'vitest';

import { renderWithLanguage } from '@/test/renderWithLanguage';
import { runningInstancesValue } from '@/test/runningInstances';

import type { InstanceInstallStage } from '../../model/installStage';
import type { Instance } from '../../model/instance';

import { RunningInstancesContext } from '../../model/runningInstancesContext';
import { InstanceActionButton } from '../InstanceActionButton';
import { InstanceLaunchTextButton } from '../InstanceLaunchTextButton';

vi.mock('../../lib/useInstanceActions', () => ({
  useInstanceActions: () => ({ launch: vi.fn(), stop: vi.fn() }),
}));

/** How many of the two buttons, the one of a card and the one with words, take part. */
const flying = (installStage: InstanceInstallStage, isRunning = false) => {
  const instance = { id: 'instance-1', installStage } as Instance;
  const state = {
    instances: {
      'instance-1': { processId: undefined, isLoading: false, isRunning },
    },
  };

  const { host } = renderWithLanguage(() => (
    <RunningInstancesContext value={runningInstancesValue(state)}>
      <InstanceActionButton flies instance={instance} />
      <InstanceLaunchTextButton instance={instance} />
    </RunningInstancesContext>
  ));

  return host.querySelectorAll('button[data-flight="action"]').length;
};

describe('the flight of the launch button', () => {
  it('should fly Play', () => {
    expect(flying('installed')).toBe(2);
  });

  it('should fly Stop', () => {
    expect(flying('installed', true)).toBe(2);
  });

  it('should not fly for an instance that is not installed', () => {
    expect(flying('not_installed')).toBe(0);
  });
});
