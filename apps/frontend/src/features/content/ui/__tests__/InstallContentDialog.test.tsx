import { createRouter, memoryHistory } from '@solidjs/router';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { closeDialog, GlobalDialogRenderer } from '@/shared/dialogs';
import { button, buttonNames } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import type { ContentItem } from '../../model/contentItem';
import type { ContentManager } from '../../model/contentManager';

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  checkCompatibility: vi.fn(),
  listContentVersion: vi.fn(),
  createWithContent: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();
  const manifest = {
    versions: [{ id: '1.21.4', type: 'release' }],
    gameVersions: [{ id: '1.21.4', versionGroup: null, loaders: [] }],
    versionGroups: [],
  };

  return {
    ...original,
    instanceCommands: {
      ...original.instanceCommands,
      list: mocks.list,
      checkCompatibility: mocks.checkCompatibility,
      listContentVersion: mocks.listContentVersion,
      createWithContent: mocks.createWithContent,
    },
    minecraftCommands: {
      ...original.minecraftCommands,
      getMinecraftVersionManifest: async () => manifest,
      getLoaderVersionManifest: async () => manifest,
    },
  };
});

import { InstallContentDialog } from '../InstallContentDialog';

const queryTest = setupQueryTest();

const item = {
  id: 'c1',
  name: 'Sodium',
  contentType: 'mod',
  loaders: ['forge'],
  gameVersions: ['1.21.4'],
} as unknown as ContentItem;

const instance = (id: string, name: string) => ({
  id,
  name,
  loader: 'fabric',
  gameVersion: '1.21.4',
  iconPath: null,
  created: '2026-01-01T00:00:00Z',
  timePlayed: '0',
});

beforeEach(() => {
  mocks.list
    .mockReset()
    .mockResolvedValue([
      instance('a', 'Skyblock'),
      instance('b', 'Vanilla'),
      instance('c', 'Unanswered'),
    ]);
  mocks.checkCompatibility.mockReset().mockResolvedValue({
    a: { isCompatible: true },
    b: { isCompatible: false },
  });
  mocks.listContentVersion.mockReset().mockResolvedValue([]);
  // The creation is not answered: what it was asked for is all these tests look at.
  mocks.createWithContent.mockReset().mockReturnValue(new Promise(() => {}));
});

// The dialogs are a store of the module: one left open would be drawn by the next test.
afterEach(() => closeDialog('unsuitableContent'));

const open = () => {
  const manager = {
    providerId: () => ({ pluginId: 'p', capabilityId: 'c' }),
    installContent: vi.fn(),
    isInstalling: () => false,
    isInstalled: () => false,
  } as unknown as ContentManager;
  const onOpenChange = vi.fn();
  const Page = () => (
    <>
      <InstallContentDialog
        open
        onOpenChange={onOpenChange}
        item={item}
        manager={manager}
      />
      <GlobalDialogRenderer />
    </>
  );
  const Router = createRouter({
    history: memoryHistory('/'),
    routes: [{ path: '*', component: Page }],
  });

  queryTest.mount(() => <Router />);

  return { manager, onOpenChange };
};

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')!;

const link = (name: string) =>
  [...dialog().querySelectorAll('a')].find(
    (anchor) => anchor.textContent.trim() === name,
  );

const row = (name: string) => link(name)!.closest('li')!;

const headings = () =>
  [...dialog().querySelectorAll('h3')].map((heading) => heading.textContent);

const listed = () => waitUntil(() => expect(link('Vanilla')).toBeDefined());

const search = (value: string) => {
  const input = dialog().querySelector<HTMLInputElement>(
    'input[placeholder="Search instance"]',
  )!;

  input.value = value;
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
  flush();
};

describe('InstallContentDialog', () => {
  it('should_count_an_instance_without_an_answer_as_fitting', async () => {
    const { manager } = open();

    await listed();

    expect(dialog().textContent).toContain('Where to install “Sodium”?');
    expect(headings()).toEqual(['Fit: 2', 'Do not fit: 1']);
    expect(row('Vanilla').textContent).toContain('Needs Forge');

    button(row('Unanswered'), 'Install')!.click();

    // What comes along is asked first.
    await waitUntil(() =>
      expect(manager.installContent).toHaveBeenCalledExactlyOnceWith(item, 'c'),
    );
  });

  it('should_ask_before_installing_into_an_unfit_instance', async () => {
    const { manager } = open();
    await listed();

    row('Vanilla').querySelector('button')!.click();

    await waitUntil(() =>
      expect(buttonNames(document.body)).toContain('Install anyway'),
    );
    expect(manager.installContent).not.toHaveBeenCalled();
  });

  it('should_narrow_the_instances_by_the_typed_name', async () => {
    open();
    await listed();

    search('van');

    expect(link('Vanilla')).toBeDefined();
    expect(link('Skyblock')).toBeUndefined();

    search('nothing like it');

    expect(dialog().textContent).toContain('No matching instances found');
  });

  const tab = (name: string) =>
    [...dialog().querySelectorAll('[role="tab"]')].find(
      (element) => element.textContent === name,
    )!;

  const chip = (name: string) => button(dialog(), name)!;

  it('should_open_on_the_new_instance_when_there_is_none', async () => {
    mocks.list.mockResolvedValue([]);
    open();

    await waitUntil(() =>
      expect(tab('New instance').getAttribute('aria-selected')).toBe('true'),
    );
    expect(tab('Existing instance').getAttribute('aria-selected')).toBe(
      'false',
    );
    // The form of the creation dialog, without its way to the catalog: this is the catalog.
    expect(button(dialog(), 'Create and install')).toBeDefined();
    expect(button(dialog(), 'Ready-made in the catalog')).toBeUndefined();
  });

  it('should_create_only_with_a_loader_the_mod_runs_on', async () => {
    mocks.list.mockResolvedValue([]);
    // The source lists no versions: what the search said of the mod is all there is.
    mocks.listContentVersion.mockRejectedValue({
      type: 'instance',
      payload: { code: 'UNSUPPORTED_OPERATION' },
    });
    const { onOpenChange } = open();
    const submit = () => button(dialog(), 'Create and install')!;

    await waitUntil(() => expect(submit().disabled).toBe(false));

    expect(chip('Forge').getAttribute('aria-disabled')).toBeNull();
    expect(chip('Fabric').getAttribute('aria-description')).toBe(
      'The mod does not support Fabric',
    );
    expect(chip('No mods').getAttribute('aria-description')).toBe(
      'The mod needs Forge',
    );

    chip('Fabric').click();
    flush();
    submit().click();

    await waitUntil(() =>
      expect(mocks.createWithContent).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          name: 'Forge 1.21.4',
          modLoader: 'forge',
          gameVersion: '1.21.4',
        }),
        expect.objectContaining({ contentId: 'c1', contentName: 'Sodium' }),
      ),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('should_close_when_an_instance_is_opened_from_it', async () => {
    const { onOpenChange } = open();
    await listed();

    link('Skyblock')!.click();

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it.each([
    [
      'the source cannot check',
      { type: 'instance', payload: { code: 'UNSUPPORTED_OPERATION' } },
    ],
    ['the check fails', new Error('offline')],
  ])('should_list_the_instances_with_no_verdicts_when_%s', async (_, error) => {
    mocks.checkCompatibility.mockRejectedValue(error);
    open();

    await listed();

    expect(headings()).toEqual([]);
    expect(dialog().textContent).not.toContain('Needs Forge');
    expect(row('Vanilla').querySelector('button[aria-label]')).toBeNull();
  });
});
