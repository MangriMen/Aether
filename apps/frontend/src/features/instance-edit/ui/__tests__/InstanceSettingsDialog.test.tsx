import { flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type { InstanceDto } from '@/platform/bindings/instance';
import type * as Ipc from '@/platform/ipc';

import {
  deferredCalls,
  newQueryClient,
  setupQueryTest,
} from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn() }));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceCommands: { ...original.instanceCommands, ...commands },
    settingsCommands: {
      ...original.settingsCommands,
      getMaxRam: () => Promise.resolve({ totalMemory: '17179869184' }),
    },
  };
});
vi.mock('../InstanceSettingsDialogHeader', () => ({
  InstanceSettingsDialogHeader: (props: { instance: { name: string } }) => (
    <h2>{props.instance.name}</h2>
  ),
}));
vi.mock('../InstanceSettingsDialogBody', () => ({
  InstanceSettingsDialogBody: () => null,
}));

import { instanceKeys } from '@/features/instance';

import { InstanceSettingsDialog } from '../InstanceSettingsDialog';

const list = deferredCalls<InstanceDto[]>(commands.list);
const get = deferredCalls<InstanceDto>(commands.get);
const queryTest = setupQueryTest();

const INSTANCE = {
  id: 'a',
  name: 'Sky pack',
  loader: 'vanilla',
  gameVersion: '1.21.4',
  installStage: 'installed',
} as InstanceDto;

describe('InstanceSettingsDialog', () => {
  it('should_ask_to_be_closed_once_its_instance_is_removed_without_saying_it_is_not_found', async () => {
    const onRemoved = vi.fn();
    const client = newQueryClient();

    queryTest.mount(
      () => (
        <InstanceSettingsDialog open instanceId='a' onRemoved={onRemoved} />
      ),
      client,
    );
    await list.answer(0, [INSTANCE]);
    await waitUntil(() =>
      expect(document.body.textContent).toContain('Sky pack'),
    );

    void client.invalidateQueries({ queryKey: instanceKeys.list() });
    flush();
    await list.answer(1, []);
    await waitUntil(() => expect(get.count).toBe(1));
    expect(document.body.textContent).toContain('Sky pack');

    await get.fail(0, { type: 'instance', payload: { code: 'NOT_FOUND' } });

    await waitUntil(() => expect(onRemoved).toHaveBeenCalledOnce());
    expect(document.body.textContent).toContain('Sky pack');
    expect(document.body.textContent).not.toContain('Instance not found');
  });
});
