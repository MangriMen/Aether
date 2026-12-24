import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { InstanceInstallStage } from '../../model/installStage';
import type { Instance } from '../../model/instance';

import {
  RunningInstancesContext,
  type RunningInstancesContextValue,
} from '../../model/runningInstancesContext';
import { InstanceActionButton } from '../InstanceActionButton';

vi.mock('../InstancePlayButton', () => ({
  InstancePlayButton: (props: { loading?: boolean }) => (
    <div data-testid='loading'>{String(props.loading === true)}</div>
  ),
}));

vi.mock('../InstanceStopButton', () => ({
  InstanceStopButton: () => null,
}));

vi.mock('../../lib/useInstanceActions', () => ({
  useInstanceActions: () => ({ launch: vi.fn(), stop: vi.fn() }),
}));

/** No game runs and none launches. */
const NOTHING_RUNS: RunningInstancesContextValue = [
  { instances: {} },
  {
    get: () => undefined,
    setIsLoading: () => undefined,
    refresh: () => Promise.resolve(),
  },
];

let dispose: (() => void) | undefined;

const mount = (installStage: InstanceInstallStage) => {
  const container = document.createElement('div');
  document.body.append(container);

  const instance = { id: 'instance-1', installStage } as Instance;

  dispose = render(
    () => (
      <RunningInstancesContext value={NOTHING_RUNS}>
        <InstanceActionButton instance={instance} />
      </RunningInstancesContext>
    ),
    container,
  );

  return container;
};

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('InstanceActionButton', () => {
  it.each([
    ['installing', 'true'],
    ['pack_installing', 'true'],
    ['not_installed', 'false'],
    ['installed', 'false'],
  ] as const)(
    'should_tell_the_loading_of_the_play_button_when_the_stage_is_%s',
    (stage, loading) => {
      expect(mount(stage).textContent).toBe(loading);
    },
  );
});
