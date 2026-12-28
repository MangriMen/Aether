import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { button } from '@/test/dom';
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

type Running = Parameters<typeof runningInstancesValue>[0];

const mount = (installStage: InstanceInstallStage, state?: Running) => {
  const instance = { id: 'instance-1', installStage } as Instance;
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

/** What the button draws: its icon, or a spinner in its place. */
const picture = (name: string, host: HTMLElement) =>
  button(host, name)!.innerHTML;

beforeEach(() => {
  actions.launch.mockClear();
  actions.stop.mockClear();
});

describe('InstanceActionButton', () => {
  it('should_launch_the_instance_and_nothing_around_it_when_play_is_clicked', () => {
    const { host, instance, onParentClick } = mount('installed');

    button(host, 'Launch')!.click();

    expect(actions.launch).toHaveBeenCalledExactlyOnceWith(instance);
    expect(actions.stop).not.toHaveBeenCalled();
    expect(onParentClick).not.toHaveBeenCalled();
  });

  it('should_stop_the_instance_and_nothing_around_it_when_stop_is_clicked', () => {
    const { host, instance, onParentClick } = mount(
      'installed',
      running({ isLoading: false, isRunning: true }),
    );

    button(host, 'Stop')!.click();

    expect(actions.stop).toHaveBeenCalledExactlyOnceWith(instance);
    expect(actions.launch).not.toHaveBeenCalled();
    expect(onParentClick).not.toHaveBeenCalled();
  });

  it.each([
    ['installing', 'Launch'],
    ['pack_installing', 'Launch'],
    ['not_installed', NOT_INSTALLED],
  ] as const)('should_block_the_launch_when_the_stage_is_%s', (stage, name) => {
    const { host } = mount(stage);

    expect(button(host, name)?.disabled).toBe(true);

    button(host, name)!.click();

    expect(actions.launch).not.toHaveBeenCalled();
  });

  it.each(['installing', 'pack_installing'] as const)(
    'should_show_a_spinner_in_place_of_the_icon_when_the_stage_is_%s',
    (stage) => {
      const idle = picture('Launch', mount('installed').host);

      expect(picture('Launch', mount(stage).host)).not.toBe(idle);
    },
  );

  it('should_show_no_spinner_when_the_instance_is_not_installed', () => {
    const idle = picture('Launch', mount('installed').host);

    expect(picture(NOT_INSTALLED, mount('not_installed').host)).toBe(idle);
  });

  it('should_spin_and_block_the_launch_while_it_is_starting', () => {
    const idle = picture('Launch', mount('installed').host);

    const { host } = mount(
      'installed',
      running({ isLoading: true, isRunning: false }),
    );

    expect(button(host, 'Launch')?.disabled).toBe(true);
    expect(picture('Launch', host)).not.toBe(idle);
  });
});
