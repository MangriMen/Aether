import { describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import {
  alert,
  deferredCalls,
  retryButton,
  setupQueryTest,
} from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  getMinecraftVersionManifest: vi.fn<() => Promise<unknown>>(),
  getLoaderVersionManifest: vi.fn<() => Promise<unknown>>(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    minecraftCommands: { ...original.minecraftCommands, ...commands },
  };
});

vi.mock('@/features/instance', () => ({
  useCreateInstance: () => ({ mutate: vi.fn() }),
}));

import { CreateCustomInstance } from '../CreateCustomInstance';

const versions = deferredCalls(commands.getMinecraftVersionManifest);
// Forge, Fabric, Quilt and NeoForge, asked in this order.
const loaders = deferredCalls(commands.getLoaderVersionManifest);
const queryTest = setupQueryTest();

const manifest = { versions: [{ id: '1.21', type: 'release' }] };

const mount = () => queryTest.mount(() => <CreateCustomInstance />);

const submit = (container: HTMLElement) =>
  container.querySelector<HTMLButtonElement>('button[type="submit"]')!;

describe('CreateCustomInstance manifests', () => {
  it('should_show_the_form_and_hold_submit_until_the_manifest_answers', async () => {
    const { container } = mount();

    expect(container.querySelector('input')).not.toBeNull();
    expect(submit(container).disabled).toBe(true);

    await versions.answer(0, manifest);
    await waitUntil(() => expect(submit(container).disabled).toBe(false));

    queryTest.expectNothingLeaked();
  });

  it('should_offer_a_retry_when_the_first_load_fails', async () => {
    const { container } = mount();

    await versions.fail(0);
    await waitUntil(() => expect(alert(container)).not.toBeNull());

    expect(submit(container).disabled).toBe(true);

    retryButton(container).click();
    await versions.answer(1, manifest);
    await waitUntil(() => expect(submit(container).disabled).toBe(false));

    expect(alert(container)).toBeNull();
    queryTest.expectNothingLeaked();
  });

  it('should_keep_the_form_usable_when_a_refetch_fails', async () => {
    const { container, client } = mount();

    await versions.answer(0, manifest);
    await waitUntil(() => expect(submit(container).disabled).toBe(false));

    for (const index of [0, 1, 2, 3]) {
      await loaders.answer(index, { gameVersions: [], versionGroups: [] });
    }

    await waitUntil(() => expect(client.isFetching()).toBe(0));

    const refetch = client.refetchQueries();

    await versions.fail(1);

    for (const index of [4, 5, 6, 7]) {
      await loaders.answer(index, { gameVersions: [], versionGroups: [] });
    }

    await refetch;

    expect(submit(container).disabled).toBe(false);
    expect(alert(container)).toBeNull();
    queryTest.expectNothingLeaked();
  });
});
