import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { button, isBlocked } from '@/test/dom';
import { renderWithLanguage } from '@/test/renderWithLanguage';
import { runningInstancesValue } from '@/test/runningInstances';

import type { InstanceInstallStage } from '../../model/installStage';
import type { Instance } from '../../model/instance';

import { RunningInstancesContext } from '../../model/runningInstancesContext';
import { InstanceActionButton } from '../InstanceActionButton';

const actions = vi.hoisted(() => ({ launch: vi.fn(), stop: vi.fn() }));

vi.mock('../../lib/useInstanceActions', () => ({
  useInstanceActions: () => actions,
}));

const NOT_INSTALLED = 'Cannot launch: the instance is not installed';
const PLAY = 'Play: Alpha';

type Running = Parameters<typeof runningInstancesValue>[0];

const mount = (installStage: InstanceInstallStage, state?: Running) => {
  const instance = {
    id: 'instance-1',
    name: 'Alpha',
    installStage,
  } as Instance;
  const onParentClick = vi.fn();

  const { host } = renderWithLanguage(() => (
    <RunningInstancesContext value={runningInstancesValue(state)}>
      <InstanceActionButton instance={instance} />
    </RunningInstancesContext>
  ));
  // Above the root, where a click stopped by the button's handler does not arrive.
  document.body.addEventListener('click', onParentClick);
  onTestFinished(() =>
    document.body.removeEventListener('click', onParentClick),
  );

  return { host, instance, onParentClick };
};

const running = (entry: { isLoading: boolean; isRunning: boolean }) => ({
  instances: { 'instance-1': { processId: undefined, ...entry } },
});

/** Whether the button shows its spinner. */
const busy = (name: string, host: HTMLElement) =>
  button(host, name)!.getAttribute('aria-busy') === 'true';

beforeEach(() => {
  actions.launch.mockClear();
  actions.stop.mockClear();
});

describe('InstanceActionButton', () => {
  it('should_launch_the_instance_and_nothing_around_it_when_play_is_clicked', () => {
    const { host, instance, onParentClick } = mount('installed');

    button(host, PLAY)!.click();

    expect(actions.launch).toHaveBeenCalledExactlyOnceWith(
      instance,
      expect.any(Function),
    );
    expect(actions.stop).not.toHaveBeenCalled();
    expect(onParentClick).not.toHaveBeenCalled();
  });

  it('should_stop_the_instance_and_nothing_around_it_when_stop_is_clicked', () => {
    const { host, instance, onParentClick } = mount(
      'installed',
      running({ isLoading: false, isRunning: true }),
    );

    button(host, 'Stop: Alpha')!.click();

    expect(actions.stop).toHaveBeenCalledExactlyOnceWith(instance);
    expect(actions.launch).not.toHaveBeenCalled();
    expect(onParentClick).not.toHaveBeenCalled();
  });

  it.each([
    ['installing', PLAY],
    ['pack_installing', PLAY],
    ['not_installed', NOT_INSTALLED],
  ] as const)('should_block_the_launch_when_the_stage_is_%s', (stage, name) => {
    const { host } = mount(stage);

    expect(isBlocked(button(host, name))).toBe(true);

    button(host, name)!.click();

    expect(actions.launch).not.toHaveBeenCalled();
  });

  it.each(['installing', 'pack_installing'] as const)(
    'should_show_a_spinner_when_the_stage_is_%s',
    (stage) => {
      expect(busy(PLAY, mount(stage).host)).toBe(true);
    },
  );

  it('should_show_no_spinner_when_the_instance_is_not_installed', () => {
    expect(busy(NOT_INSTALLED, mount('not_installed').host)).toBe(false);
  });

  it('should_spin_and_block_the_launch_while_it_is_starting', () => {
    const { host } = mount(
      'installed',
      running({ isLoading: true, isRunning: false }),
    );

    expect(isBlocked(button(host, PLAY))).toBe(true);
    expect(busy(PLAY, host)).toBe(true);
  });
});
