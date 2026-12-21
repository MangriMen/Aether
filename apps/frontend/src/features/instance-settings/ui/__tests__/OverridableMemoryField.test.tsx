import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RamSettingsDto } from '@/platform/bindings/settings';
import type * as Ipc from '@/platform/ipc';

import {
  deferredCalls,
  newQueryClient,
  setupQueryTest,
} from '../../../../test/queryTest';

const commands = vi.hoisted(() => ({
  getMaxRam: vi.fn<() => Promise<RamSettingsDto>>(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    settingsCommands: { ...original.settingsCommands, ...commands },
  };
});

import { settingsCache, settingsQueries } from '@/features/settings';

import { OverridableMemoryField } from '../OverridableMemoryField';

const calls = deferredCalls(commands.getMaxRam);
const queryTest = setupQueryTest();
const { state } = queryTest;

const RAM_8_GB: RamSettingsDto = { totalMemory: String(8192 * 1024 * 1024) };
const MAX_RAM_KEY = settingsQueries.maxRam().queryKey;

const mount = (onChange: (value: number) => void, client = newQueryClient()) =>
  queryTest.mount(
    () => <OverridableMemoryField value={2048} onChange={onChange} />,
    client,
  );

const commit = (container: HTMLElement, value: string) => {
  const input = container.querySelector<HTMLInputElement>('input[type="text"]');

  if (!input) {
    throw new Error('no input');
  }

  input.value = value;
  input.dispatchEvent(new FocusEvent('blur'));
};

// Commits until the field caps the value: the answer reaches it through query-core's timer.
const expectCappedAt = (
  container: HTMLElement,
  onChange: ReturnType<typeof vi.fn>,
  cap: number,
) =>
  vi.waitFor(() => {
    commit(container, '16000');
    expect(onChange).toHaveBeenLastCalledWith(cap);
  });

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

describe('OverridableMemoryField', () => {
  it('should_not_cap_the_value_nor_wait_when_the_ram_is_not_known_yet', async () => {
    const onChange = vi.fn();
    const { container } = mount(onChange);

    await vi.waitFor(() => expect(calls.count).toBe(1));
    commit(container, '16000');

    expect(onChange).toHaveBeenLastCalledWith(16000);
    expect(state.outerFallbackShown).toBe(false);

    await calls.answer(0, RAM_8_GB);
    await expectCappedAt(container, onChange, 8192);

    expect(state.diagnostics).toEqual([]);
  });

  it('should_not_cap_the_value_when_the_ram_cannot_be_read', async () => {
    const onChange = vi.fn();
    const { client, container } = mount(onChange);

    await calls.fail(0);
    await vi.waitFor(() =>
      expect(client.getQueryState(MAX_RAM_KEY)?.status).toBe('error'),
    );
    commit(container, '16000');

    expect(onChange).toHaveBeenLastCalledWith(16000);
    expect(state.outerErrorShown).toBe(false);
    expect(state.outerFallbackShown).toBe(false);
  });

  it('should_ask_for_the_ram_once_when_it_is_prefetched_before_the_field', async () => {
    const client = newQueryClient();
    const onChange = vi.fn();

    void settingsCache.prefetch.maxRam(client);
    const { container } = mount(onChange, client);

    expect(state.outerFallbackShown).toBe(false);

    await calls.answer(0, RAM_8_GB);
    await expectCappedAt(container, onChange, 8192);

    expect(calls.count).toBe(1);
  });

  it('should_not_ask_for_the_ram_again_once_it_is_known', async () => {
    const client = newQueryClient();
    const onChange = vi.fn();

    mount(onChange, client);
    await calls.answer(0, RAM_8_GB);
    await vi.waitFor(() =>
      expect(client.getQueryState(MAX_RAM_KEY)?.dataUpdatedAt).toBeGreaterThan(
        0,
      ),
    );
    queryTest.unmountAll();

    const { container } = mount(onChange, client);
    await expectCappedAt(container, onChange, 8192);

    expect(calls.count).toBe(1);
  });
});
