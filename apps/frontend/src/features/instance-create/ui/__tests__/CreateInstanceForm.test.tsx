import { flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Instance from '@/features/instance';
import type { NewInstance } from '@/features/instance';
import type { ModLoader, Version } from '@/features/minecraft';
import type * as Ipc from '@/platform/ipc';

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

vi.mock('@/features/instance', async (importOriginal) => ({
  ...(await importOriginal<typeof Instance>()),
  useCreateInstance: () => ({ mutate: instance.create }),
  useInstances: () => ({
    data: () => instance.names.map((name) => ({ name })),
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

const onSubmit = vi.fn<(value: NewInstance) => void>();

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

  it.each(['click', 'Enter', ' '])(
    'should_not_choose_an_unavailable_loader_by_%j',
    async (way) => {
      const container = mount(choices({ fabric: 'The mod has no Fabric' }));
      const chip = button(container, 'Fabric');

      chip.focus();

      if (way !== 'click') {
        chip.dispatchEvent(
          new KeyboardEvent('keydown', { key: way, bubbles: true }),
        );
        chip.dispatchEvent(
          new KeyboardEvent('keyup', { key: way, bubbles: true }),
        );
      }

      // jsdom does not turn a key on a button into its click.
      chip.click();
      flush();

      // Focusable, unlike a disabled button, so the reason can be read.
      expect(document.activeElement).toBe(chip);
      expect(chip.getAttribute('aria-disabled')).toBe('true');
      expect(chip.getAttribute('aria-description')).toBe(
        'The mod has no Fabric',
      );
      await waitUntil(() =>
        expect(document.body.textContent).toContain('The mod has no Fabric'),
      );
      expect(await submitted(container)).toHaveProperty('modLoader', 'vanilla');
    },
  );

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
