import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { fakeLayout, restoreLayout } from '@/test/fakeLayout';
import {
  alert,
  deferredCalls,
  retryButton,
  setupQueryTest,
} from '@/test/queryTest';
import { chooseOption } from '@/test/select';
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

const createInstance = vi.hoisted(() => vi.fn());

vi.mock('@/features/instance', () => ({
  useCreateInstance: () => ({ mutate: createInstance }),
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

const forgeManifest = {
  gameVersions: [
    {
      id: '1.21',
      stable: true,
      versionGroup: null,
      loaders: [
        { id: '51.0.0', url: '', stable: true },
        { id: '51.0.1', url: '', stable: false },
      ],
    },
  ],
  versionGroups: [],
};

const button = (container: HTMLElement, text: string) =>
  [...container.querySelectorAll('button')].find(
    (element) => element.textContent === text,
  )!;

/** The select that shows `placeholder`. */
const select = (container: HTMLElement, placeholder: string) =>
  [...container.querySelectorAll('button')].find((element) =>
    element.textContent?.startsWith(placeholder),
  )!;

const unstableForgeManifest = {
  ...forgeManifest,
  gameVersions: [
    {
      ...forgeManifest.gameVersions[0]!,
      loaders: [{ id: '51.0.1', url: '', stable: false }],
    },
  ],
};

const mountLoaded = async (forge = forgeManifest) => {
  const { container } = mount();

  await versions.answer(0, manifest);
  await loaders.answer(0, forge);

  for (const index of [1, 2, 3]) {
    await loaders.answer(index, { gameVersions: [], versionGroups: [] });
  }

  await waitUntil(() => expect(submit(container).disabled).toBe(false));

  const name = container.querySelector('input')!;

  name.value = 'My instance';
  name.dispatchEvent(new InputEvent('input', { bubbles: true }));

  return container;
};

const chooseGameVersion = (container: HTMLElement) =>
  chooseOption(select(container, 'Select game version'), '1.21');

const chooseForgeOther = async (container: HTMLElement) => {
  button(container, 'Forge').click();
  await chooseGameVersion(container);
  button(container, 'Show advanced').click();
  flush();
  button(container, 'Other').click();
  flush();
};

const submitted = async (container: HTMLElement) => {
  submit(container).click();
  await waitUntil(() => expect(createInstance).toHaveBeenCalledTimes(1));

  return createInstance.mock.calls[0]![0] as unknown;
};

describe('CreateCustomInstance submit', () => {
  beforeEach(() => {
    createInstance.mockReset();
    fakeLayout();
  });

  afterEach(() => restoreLayout());

  it('should_ask_for_a_game_version_before_a_loader_version', async () => {
    const container = await mountLoaded();
    const hint = 'Select a game version before you select a loader version';

    button(container, 'Forge').click();
    flush();
    button(container, 'Show advanced').click();
    flush();
    button(container, 'Other').click();
    flush();

    expect(container.textContent).toContain(hint);
    expect(select(container, 'Select loader version')).toBeUndefined();

    await chooseGameVersion(container);

    expect(container.textContent).not.toContain(hint);
    expect(select(container, 'Select loader version')).toBeDefined();
    queryTest.expectNothingLeaked();
  });

  it('should_send_vanilla_although_the_hidden_section_still_asks_for_a_version', async () => {
    const container = await mountLoaded();

    await chooseForgeOther(container);
    button(container, 'Vanilla').click();
    flush();

    expect(await submitted(container)).toEqual({
      name: 'My instance',
      gameVersion: '1.21',
      modLoader: 'vanilla',
      loaderVersion: undefined,
    });
  });

  it('should_send_the_picked_loader_version', async () => {
    const container = await mountLoaded();

    await chooseForgeOther(container);
    await chooseOption(select(container, 'Select loader version'), '51.0.1');

    expect(await submitted(container)).toEqual({
      name: 'My instance',
      gameVersion: '1.21',
      modLoader: 'forge',
      loaderVersion: '51.0.1',
    });
    queryTest.expectNothingLeaked();
  });

  it.each([
    ['Stable', undefined],
    ['Latest', 'latest'],
  ])('should_request_the_loader_version_for_%s', async (chip, requested) => {
    const container = await mountLoaded();

    await chooseForgeOther(container);
    await chooseOption(select(container, 'Select loader version'), '51.0.1');
    button(container, chip).click();
    flush();

    expect(await submitted(container)).toHaveProperty(
      'loaderVersion',
      requested,
    );
  });

  it('should_show_latest_when_there_is_no_stable_version', async () => {
    const container = await mountLoaded(unstableForgeManifest);

    button(container, 'Forge').click();
    await chooseGameVersion(container);
    button(container, 'Show advanced').click();
    flush();

    expect(button(container, 'Stable').disabled).toBe(true);
    expect(button(container, 'Latest').getAttribute('aria-pressed')).toBe(
      'true',
    );
    // The core takes the latest one by default.
    expect(await submitted(container)).toHaveProperty(
      'loaderVersion',
      undefined,
    );
  });

  it.each(['Hide advanced', 'Vanilla'])(
    'should_drop_latest_after_%s',
    async (chip) => {
      const container = await mountLoaded();

      await chooseForgeOther(container);
      button(container, 'Latest').click();
      flush();
      button(container, chip).click();
      flush();

      expect(await submitted(container)).toHaveProperty(
        'loaderVersion',
        undefined,
      );
    },
  );

  it('should_drop_the_picked_loader_version_when_advanced_is_hidden', async () => {
    const container = await mountLoaded();

    await chooseForgeOther(container);
    await chooseOption(select(container, 'Select loader version'), '51.0.1');
    button(container, 'Hide advanced').click();
    flush();

    expect(await submitted(container)).toEqual({
      name: 'My instance',
      gameVersion: '1.21',
      modLoader: 'forge',
      loaderVersion: undefined,
    });
  });
});
