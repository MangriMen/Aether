import { createSignal, flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Instance from '@/features/instance';
import type { NewInstance } from '@/features/instance';
import type { ModLoader, Version } from '@/features/minecraft';
import type * as Ipc from '@/platform/ipc';

import { getWorldColor } from '@/features/world';
import { fakeLayout, restoreLayout } from '@/test/fakeLayout';
import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import type {
  CreateInstanceChoices,
  LoaderChoice,
} from '../../model/instanceChoices';

const commands = vi.hoisted(() => ({
  previewIcon: vi.fn<(path: string) => Promise<string | null>>(),
  clearIconPreview: vi.fn<() => Promise<void>>(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceCommands: { ...original.instanceCommands, ...commands },
  };
});

const instance = vi.hoisted(() => ({
  create: vi.fn(),
  pick: vi.fn<() => Promise<string | null>>(),
  names: [] as string[],
}));

/** The names of the instances there are; a test may give a signal to change them. */
const instancesData = vi.hoisted(() => vi.fn<() => string[]>());

vi.mock('@/features/instance', async (importOriginal) => ({
  ...(await importOriginal<typeof Instance>()),
  useCreateInstance: () => ({ mutate: instance.create }),
  useInstances: () => ({
    data: () => instancesData().map((name) => ({ name })),
  }),
  pickInstanceIcon: instance.pick,
}));

import { CreateInstanceForm } from '../CreateInstanceForm';

const queryTest = setupQueryTest();

const version = (id: string) => ({ id, type: 'release' }) as Version;

const NEWEST = version('1.21');
const OLDER = version('1.20');

const names: Record<ModLoader, string> = {
  vanilla: 'No mods',
  fabric: 'Fabric',
  forge: 'Forge',
  quilt: 'Quilt',
  neoforge: 'NeoForge',
};

/** Forge has no loader for the newest game version. */
const choices = (
  reasons: Partial<Record<ModLoader, string>> = {},
): CreateInstanceChoices => ({
  loaders: () =>
    (Object.keys(names) as ModLoader[]).map((value): LoaderChoice => ({
      value,
      name: names[value],
      unavailableReason: reasons[value],
    })),
  allGameVersions: () => [NEWEST, OLDER],
  gameVersions: (loader) => (loader === 'forge' ? [OLDER] : [NEWEST, OLDER]),
  loaderVersions: () => [],
  isLoading: () => false,
  hasLoadError: () => false,
  retry: () => {},
  missingVersionText: (loader, missing, taken) =>
    `${loader} lacks ${missing}, took ${taken}`,
});

const onSubmit = vi.fn<(value: NewInstance) => Promise<boolean> | void>();

const mount = (given = choices()) =>
  queryTest.mount(() => (
    <CreateInstanceForm
      choices={given}
      onSubmit={onSubmit}
      footer={(canSubmit) => (
        <button type='submit' disabled={!canSubmit()}>
          Create
        </button>
      )}
    />
  )).container;

const button = (container: HTMLElement, text: string) =>
  [...container.querySelectorAll('button')].find(
    (element) => element.textContent === text,
  )!;

const click = (container: HTMLElement, text: string) => {
  button(container, text).click();
  flush();
};

const submitted = async (container: HTMLElement) => {
  onSubmit.mockClear();
  click(container, 'Create');
  await waitUntil(() => expect(onSubmit).toHaveBeenCalledTimes(1));

  return onSubmit.mock.calls[0]![0];
};

const typeName = (container: HTMLElement, value: string) => {
  const input = container.querySelector('input')!;

  input.value = value;
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
  flush();
};

beforeEach(() => {
  onSubmit.mockReset();
  instance.create.mockReset();
  instance.pick.mockReset();
  instance.names = [];
  instancesData.mockReset();
  instancesData.mockImplementation(() => instance.names);
  commands.previewIcon.mockReset();
  commands.clearIconPreview.mockReset();
  commands.clearIconPreview.mockResolvedValue();
});

describe('CreateInstanceForm', () => {
  it('should_hand_out_the_new_instance_and_create_nothing', async () => {
    const container = mount();

    typeName(container, '  My pack ');

    expect(await submitted(container)).toEqual({
      name: 'My pack',
      gameVersion: '1.21',
      modLoader: 'vanilla',
      cubeSeed: expect.any(Number),
    });
    expect(instance.create).not.toHaveBeenCalled();
    queryTest.expectNothingLeaked();
  });

  it.each([
    [[], 'Minecraft 1.21'],
    [['Minecraft 1.21'], 'Minecraft 1.21 (2)'],
    [['Minecraft 1.21', 'Minecraft 1.21 (2)'], 'Minecraft 1.21 (3)'],
  ])(
    'should_name_an_unnamed_instance_when_taken_is_%j',
    async (taken, name) => {
      instance.names = taken;
      const container = mount();

      expect(container.querySelector('input')!.placeholder).toBe(name);
      expect(await submitted(container)).toHaveProperty('name', name);
    },
  );

  it.each([
    ['keep', 'something was made', true, 'Minecraft 1.21'],
    ['renew', 'nothing was made', false, 'Minecraft 1.21 (2)'],
  ])('should_%s_the_default_name_when_%s', async (_, __, isMade, expected) => {
    const [names, setNames] = createSignal<string[]>([]);
    // Read by the form, in its own scope.
    // eslint-disable-next-line solid/reactivity
    instancesData.mockImplementation(names);

    let settle!: (value: boolean) => void;
    onSubmit.mockImplementation(
      () => new Promise<boolean>((resolve) => (settle = resolve)),
    );
    const container = mount();
    const placeholder = () => container.querySelector('input')!.placeholder;

    click(container, 'Create');
    await waitUntil(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    // The instance being made takes the name.
    setNames(['Minecraft 1.21']);
    flush();

    expect(placeholder()).toBe('Minecraft 1.21');

    settle(isMade);
    await new Promise((resolve) => setTimeout(resolve));
    flush();

    expect(placeholder()).toBe(expected);
  });

  it('should_not_choose_an_unavailable_loader_and_say_why', async () => {
    const container = mount(choices({ fabric: 'The mod has no Fabric' }));
    const chip = button(container, 'Fabric');

    // The keyboard reaches it with the arrows, as it does any chip of the group.
    button(container, 'No mods').focus();
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    );
    flush();

    expect(document.activeElement).toBe(chip);
    expect(chip.getAttribute('aria-disabled')).toBe('true');
    expect(chip.getAttribute('aria-description')).toBe('The mod has no Fabric');
    await waitUntil(() =>
      expect(document.body.textContent).toContain('The mod has no Fabric'),
    );

    // What a mouse press does, and what a browser makes of Enter and Space on a button.
    chip.click();
    flush();

    expect(await submitted(container)).toHaveProperty('modLoader', 'vanilla');
  });

  it('should_bring_the_game_version_back_with_a_loader_that_has_it', async () => {
    const container = mount();

    click(container, 'Forge');

    expect(container.textContent).toContain('forge lacks 1.21, took 1.20');
    expect(await submitted(container)).toHaveProperty('gameVersion', '1.20');

    click(container, 'Fabric');

    expect(container.textContent).not.toContain('lacks');
    expect(await submitted(container)).toHaveProperty('gameVersion', '1.21');
  });
});

const versionTrigger = (container: HTMLElement) =>
  container.querySelector<HTMLButtonElement>(
    'button[aria-label^="Game version"]',
  )!;

const search = () =>
  document.querySelector<HTMLInputElement>(
    'input[aria-label="Find a version"]',
  )!;

const rows = () =>
  [...document.querySelectorAll('[role="option"]')].map(
    (option) => option.textContent,
  );

const keydown = (element: Element, key: string) => {
  element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  flush();
};

const openVersions = async (container: HTMLElement) => {
  keydown(versionTrigger(container), 'Enter');
  await waitUntil(() => expect(document.activeElement).toBe(search()));
};

const typeQuery = (value: string) => {
  search().value = value;
  search().dispatchEvent(new InputEvent('input', { bubbles: true }));
  flush();
};

describe('CreateInstanceForm version search', () => {
  const releases = ['1.21', '1.20.1', '1.20'].map(version);
  const all = [...releases, { id: '1.20-rc1', type: 'snapshot' } as Version];
  const given = (): CreateInstanceChoices => ({
    ...choices(),
    allGameVersions: () => all,
    gameVersions: () => all,
  });

  beforeEach(() => fakeLayout());
  afterEach(() => restoreLayout());

  it('should_filter_and_take_a_version_by_the_keyboard', async () => {
    const container = mount(given());

    await openVersions(container);
    typeQuery('1.20');
    await waitUntil(() => expect(rows()).toEqual(['1.20', '1.20.1']));

    // The switch for snapshots keeps what is searched for.
    document.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
    await waitUntil(() => expect(rows()).toContain('1.20-rc1snapshot'));
    expect(search().value).toBe('1.20');

    keydown(search(), 'ArrowDown');
    keydown(search(), 'Enter');

    await waitUntil(() => expect(search()).toBeNull());
    expect(await submitted(container)).toHaveProperty('gameVersion', '1.20.1');
  });

  it('should_take_the_exact_version_by_Enter_though_a_longer_one_is_listed_first', async () => {
    const versions = ['1.21.8', '1.8.9', '1.8'].map(version);
    const container = mount({
      ...choices(),
      allGameVersions: () => versions,
      gameVersions: () => versions,
    });

    await openVersions(container);
    typeQuery('1.8');
    await waitUntil(() => expect(rows()).toEqual(['1.8', '1.8.9', '1.21.8']));

    keydown(search(), 'Enter');

    await waitUntil(() => expect(search()).toBeNull());
    expect(await submitted(container)).toHaveProperty('gameVersion', '1.8');
  });

  it('should_say_that_nothing_is_found', async () => {
    const container = mount(given());

    await openVersions(container);
    typeQuery('9.9');

    await waitUntil(() =>
      expect(document.body.textContent).toContain('No such version found.'),
    );
    expect(rows()).toEqual([]);
  });
});

const picture = (container: HTMLElement) =>
  container.querySelector('img')?.getAttribute('src');

const pick = async (container: HTMLElement, path: string) => {
  instance.pick.mockResolvedValueOnce(path);
  const calls = commands.previewIcon.mock.calls.length;

  click(container, 'Own picture');
  await waitUntil(() =>
    expect(commands.previewIcon.mock.calls).toHaveLength(calls + 1),
  );
};

describe('CreateInstanceForm picture', () => {
  it('should_show_the_picked_picture_and_send_its_own_path', async () => {
    commands.previewIcon.mockResolvedValue('asset://preview');
    const container = mount();

    await pick(container, '/pictures/a.png');
    await waitUntil(() => expect(picture(container)).toBe('asset://preview'));

    expect(await submitted(container)).toHaveProperty(
      'iconPath',
      '/pictures/a.png',
    );
    // The creation reads the file again; the preview stays until the form goes.
    expect(commands.clearIconPreview).not.toHaveBeenCalled();

    queryTest.unmountAll();

    expect(commands.clearIconPreview).toHaveBeenCalledTimes(1);
  });

  it('should_not_clear_a_preview_it_never_asked_for', () => {
    mount();
    queryTest.unmountAll();

    expect(commands.clearIconPreview).not.toHaveBeenCalled();
  });

  it('should_drop_the_picture_when_it_is_removed', async () => {
    commands.previewIcon.mockResolvedValue('asset://preview');
    const container = mount();

    await pick(container, '/pictures/a.png');
    await waitUntil(() => expect(picture(container)).toBe('asset://preview'));
    click(container, 'Remove picture');

    expect(picture(container)).toBeUndefined();
    expect(commands.clearIconPreview).toHaveBeenCalledTimes(1);
    expect(await submitted(container)).toHaveProperty('iconPath', undefined);
  });

  it('should_keep_the_picture_and_say_why_a_file_is_refused', async () => {
    commands.previewIcon
      .mockResolvedValueOnce('asset://preview')
      .mockRejectedValueOnce(new Error('not a picture'));
    const container = mount();

    await pick(container, '/pictures/a.png');
    await waitUntil(() => expect(picture(container)).toBe('asset://preview'));

    // With a picture the icon menu changes it; the labelled button removes it.
    instance.pick.mockResolvedValueOnce('/pictures/text.txt');
    const press = (selector: string, type: string) =>
      document
        .querySelector<HTMLElement>(selector)!
        .dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0 }));

    press('[aria-haspopup="true"]', 'pointerdown');
    await waitUntil(() =>
      expect(document.querySelector('[role="menuitem"]')).not.toBeNull(),
    );
    press('[role="menuitem"]', 'pointerup');

    await waitUntil(() =>
      expect(container.querySelector('[role="alert"]')).not.toBeNull(),
    );
    expect(picture(container)).toBe('asset://preview');
    expect(await submitted(container)).toHaveProperty(
      'iconPath',
      '/pictures/a.png',
    );
  });

  it('should_change_nothing_when_the_answer_is_stale', async () => {
    commands.previewIcon.mockResolvedValue(null);
    const container = mount();

    await pick(container, '/pictures/a.png');

    expect(picture(container)).toBeUndefined();
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(await submitted(container)).toHaveProperty('iconPath', undefined);
  });
});

// Without WebGL, as in jsdom, the color is what shows of a cube.
const cubeColor = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('[data-world-fallback]')?.style
    .backgroundColor;

const rollButton = (container: HTMLElement) =>
  container.querySelector<HTMLButtonElement>(
    'button[aria-label="Another cube"]',
  );

const colorOf = (seed: number) => {
  const probe = document.createElement('div');
  probe.style.backgroundColor = getWorldColor(seed);
  return probe.style.backgroundColor;
};

describe('CreateInstanceForm cube', () => {
  it('should_change_the_color_when_a_cube_is_rolled', () => {
    const container = mount();

    for (let roll = 0; roll < 40; roll++) {
      const before = cubeColor(container);

      rollButton(container)!.click();
      flush();

      expect(cubeColor(container)).not.toBe(before);
    }
  });

  it('should_send_the_shown_cube_when_the_instance_is_created', async () => {
    const container = mount();

    rollButton(container)!.click();
    flush();
    const shown = cubeColor(container);
    const { cubeSeed } = await submitted(container);

    expect(colorOf(cubeSeed!)).toBe(shown);
  });

  it('should_keep_the_cube_when_the_name_and_the_loader_change', async () => {
    const container = mount();
    const first = (await submitted(container)).cubeSeed;

    typeName(container, 'Another name');
    click(container, 'Forge');

    expect(await submitted(container)).toHaveProperty('cubeSeed', first);
  });

  it('should_hide_the_cube_button_and_keep_the_cube_when_a_picture_is_picked', async () => {
    commands.previewIcon.mockResolvedValue('asset://preview');
    const container = mount();
    const before = cubeColor(container);

    await pick(container, '/pictures/a.png');
    await waitUntil(() => expect(picture(container)).toBe('asset://preview'));

    expect(rollButton(container)).toBeNull();
    const { cubeSeed } = await submitted(container);
    expect(colorOf(cubeSeed!)).toBe(before);

    click(container, 'Remove picture');

    expect(cubeColor(container)).toBe(before);
    expect(rollButton(container)).not.toBeNull();
  });
});
