import { createRoot, createSignal, flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type { EditInstance, Instance } from '@/features/instance';

import { useWindowSettingsHandler } from '../useWindowSettingsHandler';

const instanceWith = (forceFullscreen: boolean) =>
  ({
    id: 'one',
    window: {
      isActive: true,
      data: { forceFullscreen, gameResolution: [1280, 720] },
    },
  }) as Instance;

const mount = (
  editInstance: (args: { id: string; edit: EditInstance }) => Promise<unknown>,
) =>
  createRoot((dispose) => {
    const [instance, setInstance] = createSignal(instanceWith(false));
    const handler = useWindowSettingsHandler({
      instance,
      editInstance: () => editInstance,
    });

    return { ...handler, setInstance, dispose };
  });

describe('useWindowSettingsHandler', () => {
  it('completes the edit with the instance as it is at save time', async () => {
    const editInstance = vi.fn(() => Promise.resolve());
    const { onChange, initialValues, setInstance, dispose } =
      mount(editInstance);

    setInstance(instanceWith(true));
    flush();

    expect(initialValues()?.forceFullscreen).toBe(true);
    await onChange({ resolution: { width: 1920, height: 1080 } });

    expect(editInstance).toHaveBeenCalledExactlyOnceWith({
      id: 'one',
      edit: {
        window: { forceFullscreen: true, gameResolution: [1920, 1080] },
      },
    });
    dispose();
  });

  it('sends nothing for an empty edit', async () => {
    const editInstance = vi.fn(() => Promise.resolve());
    const { onChange, dispose } = mount(editInstance);

    await onChange({});

    expect(editInstance).not.toHaveBeenCalled();
    dispose();
  });

  it('rejects when the save fails, so the form can put the value back', async () => {
    const { onChange, dispose } = mount(() =>
      Promise.reject(new Error('core refused')),
    );

    await expect(onChange({ forceFullscreen: true })).rejects.toThrow(
      'core refused',
    );
    dispose();
  });
});
