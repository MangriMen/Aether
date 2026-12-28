import { flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Plugin, PluginSettings } from '@/features/plugins';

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

import { pluginsCache } from '@/features/plugins';

import { PluginsPane } from '../PluginsPane';

type Provider = { sourceType: 'github'; name: string };

const list = deferredCalls<Plugin[]>(commands.list);
const settings = deferredCalls<PluginSettings | null>(commands.getSettings);
const providers = deferredCalls<Provider[]>(commands.getAvailableProviders);

const queryTest = setupQueryTest();
const { state } = queryTest;

beforeEach(() => {
  // The icons of the header are sized by a ResizeObserver, which jsdom lacks.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  commands.listSkippedDirs.mockResolvedValue([]);
  commands.getReadme.mockResolvedValue(null);
  commands.getApiVersion.mockResolvedValue('0.5.0');
  commands.isWideAllowedHost.mockResolvedValue(false);
  commands.listPluginReleases.mockReturnValue(new Promise(() => {}));
  commands.editSettings.mockResolvedValue(undefined);
  commands.get.mockImplementation((id: string) => Promise.resolve(plugin(id)));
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
  verified: true,
  hostFunctionRisks: [],
});

const savedSettings = (hostPath: string): PluginSettings => ({
  allowedHosts: [],
  localHosts: [],
  allowedPaths: [{ hostPath, pluginPath: '/mnt/packs', readOnly: true }],
  ignoredPaths: [],
  commandApprovals: [],
});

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
