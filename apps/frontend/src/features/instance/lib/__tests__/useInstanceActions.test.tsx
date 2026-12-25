import type { JSX } from '@solidjs/web';

import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { runningInstancesValue } from '@/test/runningInstances';

import type { Instance } from '../../model/instance';

import { RunningInstancesContext } from '../../model/runningInstancesContext';
import { useInstanceActions } from '../useInstanceActions';

const toasts = vi.hoisted(() => ({
  show: vi.fn((_toast: { description: JSX.Element }) => 1),
  close: vi.fn(),
}));

vi.mock('@/shared/ui-kit', () => ({
  showToast: toasts.show,
  closeToast: toasts.close,
  Button: (props: { onClick: (e: MouseEvent) => void }) => (
    <button onClick={(e) => props.onClick(e)} />
  ),
}));

vi.mock('@/shared/i18n', () => ({
  useTranslation: () => [{ t: (key: string) => key }],
}));

const removal = vi.hoisted(() => ({
  // Never settles: the removal is still going on.
  remove: vi.fn(() => new Promise<void>(() => {})),
}));

vi.mock('../../api/instanceQueries', () => ({
  useRemoveInstance: () => ({ mutate: removal.remove }),
}));

vi.mock('../../api/instanceLaunch', () => ({
  useLaunchInstance: () => ({ mutate: vi.fn(), isPending: false }),
  useStopInstance: () => ({ mutate: vi.fn() }),
}));

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('useInstanceActions', () => {
  it('closes the offer of a forced removal as soon as it is taken', async () => {
    const instance = {
      id: 'instance-1',
      name: 'Instance',
      installStage: 'not_installed',
    } as Instance;
    let actions!: ReturnType<typeof useInstanceActions>;

    const Consumer = () => {
      actions = useInstanceActions();

      return null;
    };

    dispose = render(
      () => (
        <RunningInstancesContext value={runningInstancesValue()}>
          <Consumer />
        </RunningInstancesContext>
      ),
      document.body,
    );

    await actions.remove(instance);

    dispose();
    dispose = render(
      () => toasts.show.mock.lastCall?.[0].description,
      document.body,
    );
    document.body.querySelector('button')?.click();

    await expect.poll(() => removal.remove).toHaveBeenCalled();
    expect(toasts.close).toHaveBeenCalledWith(1);
  });
});
