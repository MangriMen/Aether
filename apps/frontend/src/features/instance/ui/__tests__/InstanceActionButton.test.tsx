import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { runningInstancesValue } from '@/test/runningInstances';

import type { InstanceInstallStage } from '../../model/installStage';
import type { Instance } from '../../model/instance';

import { RunningInstancesContext } from '../../model/runningInstancesContext';
import { InstanceActionButton } from '../InstanceActionButton';

vi.mock('@/shared/i18n', () => ({
  useTranslation: () => [{ t: (key: string) => key }],
}));

vi.mock('../InstancePlayButton', () => ({
  InstancePlayButton: (props: { loading?: boolean; label?: string }) => (
    <div data-testid='loading' title={props.label}>
      {String(props.loading === true)}
    </div>
  ),
}));

vi.mock('../InstanceStopButton', () => ({
  InstanceStopButton: () => null,
}));

vi.mock('../../lib/useInstanceActions', () => ({
  useInstanceActions: () => ({ launch: vi.fn(), stop: vi.fn() }),
}));

let dispose: (() => void) | undefined;

const mount = (installStage: InstanceInstallStage) => {
  const container = document.createElement('div');
  document.body.append(container);

  const instance = { id: 'instance-1', installStage } as Instance;

  dispose = render(
    () => (
      <RunningInstancesContext value={runningInstancesValue()}>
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

  it.each([
    ['not_installed', 'instance.launchNotInstalled'],
    ['installed', 'instance.launch'],
  ] as const)(
    'should_label_the_play_button_when_the_stage_is_%s',
    (stage, label) => {
      expect(mount(stage).querySelector('div')?.title).toBe(label);
    },
  );
});
