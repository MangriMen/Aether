import { flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type { Instance } from '@/features/instance';
import type { DefaultInstanceSettingsDto } from '@/platform/bindings/settings';
import type * as Ipc from '@/platform/ipc';

import {
  alert,
  deferredCalls,
  hasSkeleton,
  newQueryClient,
  retryButton,
  setupQueryTest,
} from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const getDefaultInstanceSettings = vi.hoisted(() =>
  vi.fn<() => Promise<DefaultInstanceSettingsDto>>(),
);

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    settingsCommands: {
      ...original.settingsCommands,
      getDefaultInstanceSettings,
      getMaxRam: () => Promise.resolve({ totalMemory: '17179869184' }),
    },
  };
});
vi.mock('@tauri-apps/api/window', () => ({
  currentMonitor: () => Promise.resolve(null),
}));
vi.mock('@tauri-apps/plugin-os', () => ({ platform: () => 'windows' }));

// It has a test of its own, and needs the running instances.
vi.mock('../RemoveInstanceGroup', () => ({ RemoveInstanceGroup: () => null }));

import { SettingsTabsProvider } from '@/shared/settings-layout';

import { InstanceSettingsDialogBody } from '../InstanceSettingsDialogBody';

const calls = deferredCalls(getDefaultInstanceSettings);
const { answer, fail } = calls;
const queryTest = setupQueryTest();
const { state } = queryTest;

const DEFAULTS: DefaultInstanceSettingsDto = {
  launchArgs: [],
  envVars: [],
  memory: { maximum: 2048 },
  window: { forceFullscreen: false, gameResolution: [960, 540] },
  hooks: { preLaunch: '', wrapper: '', postExit: '' },
};

const INSTANCE: Instance = {
  id: 'instance-1',
  name: 'Survival',
  iconPath: null,
  installStage: 'installed',
  gameVersion: '1.21.4',
  loader: 'vanilla',
  loaderVersion: null,
  javaPath: { isActive: false, data: '' },
  launchArgs: { isActive: false, data: [] },
  envVars: { isActive: false, data: [] },
  memory: { isActive: false, data: { maximum: 1024 } },
  window: {
    isActive: false,
    data: { forceFullscreen: false, gameResolution: [800, 600] },
  },
  created: '2026-01-01T00:00:00Z',
  modified: '2026-01-01T00:00:00Z',
  lastPlayed: null,
  timePlayed: 0,
  recentTimePlayed: '0',
  hooks: {
    isActive: false,
    data: { preLaunch: '', wrapper: '', postExit: '' },
  },
  packInfo: null,
  packPending: false,
};

/** Mounts the body as the dialog route does, under the page's loading boundary. */
const mount = (tab: string) =>
  queryTest.mount(
    () => (
      <SettingsTabsProvider>
        <InstanceSettingsDialogBody instance={INSTANCE} defaultValue={tab} />
      </SettingsTabsProvider>
    ),
    newQueryClient({ staleTime: 60_000 }),
  );

const hasNameField = (container: HTMLElement) =>
  [...container.querySelectorAll('label')].some(
    (label) => label.textContent === 'Name',
  );

const widthInput = (container: HTMLElement) =>
  container.querySelector<HTMLInputElement>('input[aria-label="Window width"]');

describe('InstanceSettingsDialogBody', () => {
  it('shows the general tab without waiting for the default settings', async () => {
    const { container } = mount('general');

    await waitUntil(() => expect(hasNameField(container)).toBe(true));

    expect(hasSkeleton(container)).toBe(false);
    expect(state.diagnostics).toEqual([]);
    expect(state.outerFallbackShown).toBe(false);
    expect(state.outerErrorShown).toBe(false);
  });

  it('shows a skeleton in the window tab, then the inherited values', async () => {
    const { container } = mount('window');

    expect(hasSkeleton(container)).toBe(true);
    expect(widthInput(container)).toBeNull();

    await answer(0, DEFAULTS);
    await waitUntil(() => expect(widthInput(container)?.value).toBe('960'));

    expect(hasSkeleton(container)).toBe(false);
    expect(alert(container)).toBeNull();
    expect(state.diagnostics).toEqual([]);
    expect(state.outerFallbackShown).toBe(false);
    expect(state.outerErrorShown).toBe(false);
  });

  it.each(['java-and-memory', 'hooks'])(
    'shows a skeleton in the %s tab, then its form',
    async (tab) => {
      const { container } = mount(tab);

      expect(hasSkeleton(container)).toBe(true);
      expect(container.querySelector('form')).toBeNull();

      await answer(0, DEFAULTS);
      await waitUntil(() =>
        expect(container.querySelector('form')).not.toBeNull(),
      );

      expect(hasSkeleton(container)).toBe(false);
      expect(alert(container)).toBeNull();
      expect(state.diagnostics).toEqual([]);
      expect(state.outerFallbackShown).toBe(false);
      expect(state.outerErrorShown).toBe(false);
    },
  );

  it('shows an error in the window tab and loads again on retry', async () => {
    const { container } = mount('window');

    await fail(0);
    await waitUntil(() =>
      expect(alert(container)?.textContent).toContain(
        'Could not load the default instance settings.',
      ),
    );

    retryButton(container).click();
    flush();
    await answer(1, DEFAULTS);
    await waitUntil(() => expect(widthInput(container)?.value).toBe('960'));

    expect(alert(container)).toBeNull();
    expect(state.outerFallbackShown).toBe(false);
    expect(state.outerErrorShown).toBe(false);
  });
});
