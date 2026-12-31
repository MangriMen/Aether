import { toaster } from '@kobalte/core/toast';
import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { TFunction } from '@/shared/i18n';

import { Toaster } from '@/shared/ui-kit';

import type { Instance } from '../../model/instance';

import { createRunningInstancesStore } from '../../model/runningInstances';
import { showRemovalBlocked } from '../showRemovalBlocked';

let dispose: (() => void) | undefined;

const toasts = () => document.querySelectorAll('[role="status"]');

const stopButton = () =>
  [...document.querySelectorAll('button')].find(
    (el) => el.textContent === 'instance.stop',
  );

/** A toast about a running game, and what the game does next. */
const refuseRemoval = () => {
  dispose = render(() => <Toaster />, document.body);
  const store = createRunningInstancesStore();
  const onStop = vi.fn();

  const process = (processId: string, isRunning: boolean) => {
    store.applyProcessUpdate({ instanceId: 'a', processId, isRunning });
    flush();
  };

  const show = () =>
    showRemovalBlocked({
      instance: { id: 'a', name: 'A' } as Instance,
      getRunning: (id) => store.state.instances[id],
      onStop,
      t: ((key: string) => key) as TFunction,
    });

  process('first', true);
  show();

  return { store, process, show, onStop };
};

afterEach(() => {
  toaster.clear();
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('showRemovalBlocked', () => {
  it('should_keep_one_toast_when_the_removal_is_tried_again', async () => {
    const { show } = refuseRemoval();
    await expect.poll(stopButton).toBeDefined();

    show();

    await expect.poll(() => toasts().length).toBe(1);
  });

  it('should_close_the_toast_when_the_game_ends', async () => {
    const { process, onStop } = refuseRemoval();
    await expect.poll(stopButton).toBeDefined();
    stopButton()!.click();
    expect(onStop).toHaveBeenCalledTimes(1);

    process('first', false);

    await expect.poll(() => toasts().length).toBe(0);
  });

  it('should_not_stop_a_later_game_when_it_takes_the_place_of_the_refused_one', async () => {
    const { process, onStop } = refuseRemoval();
    await expect.poll(stopButton).toBeDefined();
    const button = stopButton()!;

    process('second', true);
    button.click();

    expect(onStop).not.toHaveBeenCalled();
    await expect.poll(() => toasts().length).toBe(0);
  });

  it('should_tell_of_the_removal_with_no_stop_when_the_instance_is_being_removed', async () => {
    const { store, process, show } = refuseRemoval();
    process('first', false);
    await expect.poll(() => toasts().length).toBe(0);
    store.applyLoadingChange('a', true);
    flush();

    show();

    await expect
      .poll(() => document.body.textContent)
      .toContain('instance.instanceSettings.removeBlocked.removing');
    expect(stopButton()).toBeUndefined();

    store.applyLoadingChange('a', false);
    flush();

    await expect.poll(() => toasts().length).toBe(0);
  });
});
