import { createForm } from '@formisch/solid/v2';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RamSettingsDto } from '@/platform/bindings/settings';
import type * as Ipc from '@/platform/ipc';

import { newQueryClient, setupQueryTest } from '@/test/queryTest';

const commands = vi.hoisted(() => ({
  getMaxRam: vi.fn(() => new Promise<RamSettingsDto>(() => {})),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    settingsCommands: { ...original.settingsCommands, ...commands },
  };
});

import { JavaAndMemorySettingsSchema } from '../../model/javaAndMemorySettingsSchema';
import { MemoryFieldSection } from '../MemoryFieldSection';

const queryTest = setupQueryTest();

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );

  return () => vi.unstubAllGlobals();
});

describe('MemoryFieldSection', () => {
  it('saves the value still waiting when the field goes away', () => {
    const onChangePartial = vi.fn();
    const { container } = queryTest.mount(() => {
      const form = createForm({ schema: JavaAndMemorySettingsSchema });

      return (
        <MemoryFieldSection form={form} onChangePartial={onChangePartial} />
      );
    }, newQueryClient());

    const input =
      container.querySelector<HTMLInputElement>('input[type="text"]')!;
    input.value = '4096';
    input.dispatchEvent(new FocusEvent('blur'));

    expect(onChangePartial).not.toHaveBeenCalled();

    queryTest.unmountAll();

    expect(onChangePartial).toHaveBeenCalledExactlyOnceWith({
      memory: { maximum: 4096 },
    });
  });
});
