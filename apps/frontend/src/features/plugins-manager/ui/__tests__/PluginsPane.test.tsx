import { createSignal, flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Plugin, PluginSettingsView } from '@/features/plugins';

import { group } from '@/test/dom';
import {
  alert,
  deferredCalls,
  hasSkeleton,
  newQueryClient,
  retryButton,
  setupQueryTest,
} from '@/test/queryTest';
import { waitForText, waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  getSettings: vi.fn(),
  getAvailableProviders: vi.fn(),
  listSkippedDirs: vi.fn(),
  getReadme: vi.fn(),
  getApiVersion: vi.fn(),
  editSettings: vi.fn(),
  isWideAllowedHost: vi.fn(),
  listPluginReleases: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  pluginsCommands: commands,
  instanceCommands: { listImporters: () => Promise.resolve([]) },
}));

vi.mock('@/features/appearance', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useThemeContext: () => [{ disableAnimations: true }, {}],
}));

// jsdom has no layout: the width the view measures, none unless a test sets it.
const view = vi.hoisted(() => ({ width: (): number | null => null }));

vi.mock('@solid-primitives/resize-observer', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createElementSize: () => ({
    get clientWidth() {
      return view.width();
    },
  }),
}));

import { pluginsCache } from '@/features/plugins';

import { PluginsPane } from '../PluginsPane';

type Provider = { sourceType: 'github'; name: string };

const list = deferredCalls<Plugin[]>(commands.list);
const settings = deferredCalls<PluginSettingsView>(commands.getSettings);
const providers = deferredCalls<Provider[]>(commands.getAvailableProviders);

const queryTest = setupQueryTest();
const { state } = queryTest;

beforeEach(() => {
  commands.listSkippedDirs.mockResolvedValue([]);
  commands.getReadme.mockResolvedValue(null);
  commands.getApiVersion.mockResolvedValue('0.5.0');
  commands.isWideAllowedHost.mockResolvedValue(false);
  commands.listPluginReleases.mockReturnValue(new Promise(() => {}));
  commands.editSettings.mockResolvedValue(undefined);
  commands.get.mockImplementation((id: string) => Promise.resolve(plugin(id)));
  view.width = () => null;
});

const plugin = (id: string): Plugin => ({
  manifest: {
    metadata: {
      id,
      name: `Name ${id}`,
      version: `1.0.0-${id}`,
      description: `About ${id}`,
      authors: [`Author ${id}`],
      license: null,
    },
    runtime: { allowedHosts: [], allowedPaths: [] },
    load: { type: 'extism', file: 'plugin.wasm' },
    api: { version: '^0.5.0', hostFunctions: [] },
  },
  capabilities: null,
  state: 'loaded',
  stateReason: null,
  restartNeeded: false,
  origin: { type: 'local' },
  hostFunctionRisks: [],
});

const savedSettings = (hostPath: string): PluginSettingsView => {
  const nothing = {
    allowedHosts: [],
    localHosts: [],
    allowedPaths: [],
    ignoredPaths: [],
    commandApprovals: [],
  };

  return {
    settings: {
      ...nothing,
      allowedPaths: [{ hostPath, pluginPath: '/mnt/packs', readOnly: true }],
    },
    unagreed: nothing,
    agreedManifestHosts: [],
    behindLinks: [],
  };
};

const mount = (client = newQueryClient({ staleTime: 60_000 })) =>
  queryTest.mount(() => <PluginsPane />, client);

/** The buttons that pick a plugin. */
const cardButtons = (container: HTMLElement) => [
  ...(group(container, 'Plugins')?.querySelectorAll<HTMLButtonElement>(
    'button[aria-pressed]',
  ) ?? []),
];

const cards = (container: HTMLElement) =>
  cardButtons(container).map((card) => card.textContent);

const select = (container: HTMLElement, name: string) => {
  cardButtons(container)
    .find((card) => card.textContent.includes(name))!
    .click();
  flush();
};

/** The open tab of the details shown. */
const panel = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('[role="tabpanel"]');

const press = (element: Element) => {
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
    element.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        button: 0,
        pointerType: 'mouse',
      }),
    );
  }

  (element as HTMLElement).click();
  flush();
};

const openSettingsTab = async (container: HTMLElement) => {
  await waitUntil(() => expect(panel(container)).not.toBeNull());
  press(
    [...container.querySelectorAll('[role="tab"]')].find((tab) =>
      tab.textContent.includes('Settings'),
    )!,
  );
};

describe('PluginsPane', () => {
  it('shows a skeleton, then the list, with nothing reaching the outer boundaries', async () => {
    const { container } = mount();

    expect(hasSkeleton(container)).toBe(true);

    await list.answer(0, [plugin('a'), plugin('b')]);
    await waitUntil(() => expect(cards(container)).toHaveLength(2));

    expect(hasSkeleton(container)).toBe(false);
    queryTest.expectNothingLeaked();
  });

  it('shows an error, and the list after a retry', async () => {
    const { container } = mount();

    await list.fail(0);
    await waitUntil(() => expect(alert(container)).not.toBeNull());

    retryButton(container).click();
    await list.answer(1, [plugin('a')]);
    await waitUntil(() => expect(cards(container)).toHaveLength(1));

    expect(alert(container)).toBeNull();
    expect(state.outerFallbackShown).toBe(false);
    expect(state.outerErrorShown).toBe(false);
  });

  it('should_open_the_menu_of_a_card_when_the_keyboard_asks_the_focused_card', async () => {
    const { container } = mount();
    await list.answer(0, [plugin('a')]);
    await waitUntil(() => expect(cards(container)).toHaveLength(1));
    const card = cardButtons(container)[0]!;
    card.focus();

    // What Shift+F10 and the menu key send: to the focused element, and nothing inside it.
    card.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
    );

    const menu = () => document.querySelector('[role="menu"]');
    await waitUntil(() => expect(menu()).not.toBeNull());

    menu()!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );

    await waitUntil(() => expect(menu()).toBeNull());
  });

  it('says there are no plugins for an empty list', async () => {
    const { container } = mount();

    await list.answer(0, []);
    await waitUntil(() =>
      expect(container.textContent).toContain('No plugins'),
    );

    queryTest.expectNothingLeaked();
  });

  it('shows the plugin picked next at once, and its settings after their answer', async () => {
    const { container } = mount();

    await list.answer(0, [plugin('a'), plugin('b')]);
    await waitUntil(() => expect(cards(container)).toHaveLength(2));
    select(container, 'Name a');
    await openSettingsTab(container);
    await settings.answer(0, savedSettings('C:/a'));
    await waitForText(container, 'C:/a');

    select(container, 'Name b');

    expect(container.textContent).toContain('1.0.0-b');
    expect(container.textContent).not.toContain('1.0.0-a');
    expect(container.textContent).not.toContain('C:/a');
    expect(hasSkeleton(panel(container)!)).toBe(true);

    await settings.answer(1, savedSettings('C:/b'));
    await waitForText(container, 'C:/b');

    expect(hasSkeleton(panel(container)!)).toBe(false);
    queryTest.expectNothingLeaked();
  });

  it('keeps the details and the settings through a sync, then shows the new answers', async () => {
    const { client, container } = mount();

    await list.answer(0, [plugin('a')]);
    await waitUntil(() => expect(cards(container)).toHaveLength(1));
    select(container, 'Name a');
    await openSettingsTab(container);
    await settings.answer(0, savedSettings('C:/a'));
    await waitForText(container, 'C:/a');

    void pluginsCache.invalidate.all(client);
    await vi.waitFor(() => expect(settings.count).toBe(2));
    flush();

    expect(container.textContent).toContain('1.0.0-a');
    expect(container.textContent).toContain('C:/a');
    expect(alert(container)).toBeNull();

    await list.answer(1, [plugin('a')]);
    await settings.answer(1, savedSettings('C:/synced'));
    await waitForText(container, 'C:/synced');

    expect(alert(container)).toBeNull();
    queryTest.expectNothingLeaked();
  });

  it('shows what the backend saved after an edit asks for the settings again', async () => {
    const { container } = mount();

    await list.answer(0, [plugin('a')]);
    await waitUntil(() => expect(cards(container)).toHaveLength(1));
    select(container, 'Name a');
    await openSettingsTab(container);
    await settings.answer(0, savedSettings('C:/a'));
    await waitForText(container, 'C:/a');

    press(panel(container)!.querySelector('button[aria-label="Remove"]')!);
    await vi.waitFor(() =>
      expect(commands.editSettings).toHaveBeenCalledWith(
        'a',
        expect.objectContaining({ allowedPaths: [] }),
      ),
    );

    await settings.answer(1, savedSettings('C:/server'));
    await waitForText(container, 'C:/server');

    expect(container.textContent).not.toContain('C:/a');
    queryTest.expectNothingLeaked();
  });

  it('starts the plugin picked next on its first tab, not on the one chosen before', async () => {
    const withCapabilities = (id: string): Plugin => ({
      ...plugin(id),
      capabilities: { importers: [], updaters: [], contentProviders: [] },
    });
    const selectedTab = (container: HTMLElement) =>
      container.querySelector('[role="tab"][aria-selected="true"]')
        ?.textContent;
    const { container } = mount();

    await list.answer(0, [withCapabilities('a'), withCapabilities('b')]);
    await waitUntil(() => expect(cards(container)).toHaveLength(2));
    select(container, 'Name a');
    await waitUntil(() => expect(selectedTab(container)).toBe('Capabilities'));
    await openSettingsTab(container);
    await waitUntil(() => expect(selectedTab(container)).toBe('Settings'));

    select(container, 'Name b');

    await waitUntil(() => expect(selectedTab(container)).toBe('Capabilities'));
    expect(container.textContent).toContain('1.0.0-b');
  });

  it('keeps the details of the picked plugin when one above it leaves the list', async () => {
    const { client, container } = mount();

    await list.answer(0, [plugin('a'), plugin('b'), plugin('c')]);
    await waitUntil(() => expect(cards(container)).toHaveLength(3));
    select(container, 'Name c');
    await waitForText(container, '1.0.0-c');

    void pluginsCache.invalidate.list(client);
    await list.answer(1, [plugin('a'), plugin('c')]);
    await waitUntil(() => expect(cards(container)).toHaveLength(2));

    expect(container.textContent).toContain('1.0.0-c');
    expect(container.textContent).not.toContain('1.0.0-b');
    queryTest.expectNothingLeaked();
  });

  it('gives a narrow view to the picked plugin, with a way back to the list', async () => {
    const [width, setWidth] = createSignal(352);
    view.width = width;
    const { container } = mount();

    const resize = (next: number) => {
      setWidth(next);
      flush();
    };

    const back = () =>
      [...container.querySelectorAll('button')].find(
        (button) => button.textContent === 'Back to plugins',
      ) ?? null;

    await list.answer(0, [plugin('a'), plugin('b')]);
    await waitUntil(() => expect(cards(container)).toHaveLength(2));
    expect(back()).toBeNull();

    select(container, 'Name b');

    await waitUntil(() => expect(document.activeElement).toBe(back()));
    expect(container.textContent).toContain('1.0.0-b');

    // What stays on screen through a resize keeps the focus.
    const tab = container.querySelector<HTMLElement>('[role="tab"]')!;
    tab.focus();
    resize(700);
    expect(back()).toBeNull();
    expect(document.activeElement).toBe(tab);
    resize(352);
    expect(document.activeElement).toBe(tab);
    back()!.focus();

    press(back()!);

    await waitUntil(() =>
      expect(document.activeElement).toBe(cardButtons(container)[1]),
    );
    expect(back()).toBeNull();
    expect(container.textContent).not.toContain('1.0.0-b');
    queryTest.expectNothingLeaked();
  });

  it('shows the add view without waiting on the providers in its title', async () => {
    const { container } = mount();

    await list.answer(0, [plugin('a')]);
    await waitUntil(() => expect(cards(container)).toHaveLength(1));
    press(container.querySelector('button[aria-label="Add plugin"]')!);

    expect(
      container.querySelector('button[aria-label="Back to plugins"]'),
    ).not.toBeNull();
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      'Loading...',
    );

    await providers.fail(0);
    await waitUntil(() => expect(alert(container)).not.toBeNull());

    retryButton(container).click();
    await providers.answer(1, [{ sourceType: 'github', name: 'GitHub' }]);
    await waitUntil(() =>
      // The GitHub view's address field.
      expect(container.querySelector('input')).not.toBeNull(),
    );

    expect(alert(container)).toBeNull();
    queryTest.expectNothingLeaked();
  });

  it('says there is nothing to install from when no provider is offered', async () => {
    const { container } = mount();

    await list.answer(0, []);
    press(container.querySelector('button[aria-label="Add plugin"]')!);
    await providers.answer(0, []);

    await waitForText(container, 'There is nothing to install plugins from');

    expect(container.querySelector('input')).toBeNull();
    queryTest.expectNothingLeaked();
  });
});
