import { QueryClient } from '@tanstack/solid-query';
import { flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type * as Errors from '@/features/errors';
import type {
  DefaultInstanceSettingsDto,
  EditDefaultInstanceSettingsDto,
} from '@/platform/bindings/settings';
import type * as Ipc from '@/platform/ipc';

import {
  alert,
  deferredCalls,
  hasSkeleton,
  retryButton,
  setupQueryTest,
} from '../../../../test/queryTest';
import { waitUntil } from '../../../../test/waitUntil';

const commands = vi.hoisted(() => ({
  getDefaultInstanceSettings:
    vi.fn<() => Promise<DefaultInstanceSettingsDto>>(),
  editDefaultInstanceSettings:
    vi.fn<
      (
        edit: EditDefaultInstanceSettingsDto,
      ) => Promise<DefaultInstanceSettingsDto>
    >(),
  getMaxRam: vi.fn(() => Promise.resolve({ totalMemory: '17179869184' })),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    settingsCommands: { ...original.settingsCommands, ...commands },
  };
});
vi.mock('@/features/errors', async (importOriginal) => ({
  ...(await importOriginal<typeof Errors>()),
  showError: vi.fn(),
}));
vi.mock('@tauri-apps/api/window', () => ({
  currentMonitor: () => Promise.resolve(null),
}));

import { defaultInstanceSettingsKeys } from '../../api/defaultInstanceSettingsKeys';
import { DefaultInstanceSettingsPane } from '../DefaultInstanceSettingsPane';

const calls = deferredCalls(commands.getDefaultInstanceSettings);
const { answer, fail } = calls;
const queryTest = setupQueryTest();
const { state } = queryTest;

const STORED: DefaultInstanceSettingsDto = {
  launchArgs: [],
  envVars: [],
  memory: { maximum: 2048 },
  window: { forceFullscreen: true, gameResolution: [960, 540] },
  hooks: { preLaunch: 'echo start', wrapper: '', postExit: '' },
};

// As in the app: the three forms observe the query too, and a fresh answer is not asked again.
const mount = () =>
  queryTest.mount(
    () => <DefaultInstanceSettingsPane />,
    new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
    }),
  );

const widthInput = (container: HTMLElement) =>
  container.querySelector<HTMLInputElement>('input[aria-label="Window width"]');

const preLaunchInput = (container: HTMLElement) =>
  container.querySelector<HTMLInputElement>(
    'input[placeholder="Enter command"]',
  )!;

const showsForms = (container: HTMLElement, width: string) =>
  waitUntil(() => expect(widthInput(container)?.value).toBe(width));

const lastEdit = () =>
  commands.editDefaultInstanceSettings.mock.calls.at(-1)?.[0];

const type = (input: HTMLInputElement, value: string) => {
  input.value = value;
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
};

describe('DefaultInstanceSettingsPane', () => {
  it('shows a skeleton, then the forms with the stored values', async () => {
    const { container } = mount();

    expect(hasSkeleton(container)).toBe(true);
    expect(widthInput(container)).toBeNull();

    await answer(0, STORED);
    await showsForms(container, '960');

    expect(preLaunchInput(container).value).toBe('echo start');
    expect(hasSkeleton(container)).toBe(false);
    expect(alert(container)).toBeNull();
    expect(calls.count).toBe(1);
    expect(state.diagnostics).toEqual([]);
    expect(state.outerFallbackShown).toBe(false);
    expect(state.outerErrorShown).toBe(false);
  });

  it('shows an error and loads again on retry', async () => {
    const { container } = mount();

    await fail(0);
    await waitUntil(() =>
      expect(alert(container)?.textContent).toContain(
        'Could not load the default instance settings.',
      ),
    );

    retryButton(container).click();
    flush();
    await answer(1, STORED);
    await showsForms(container, '960');

    expect(alert(container)).toBeNull();
    expect(state.outerFallbackShown).toBe(false);
    expect(state.outerErrorShown).toBe(false);
  });

  it('saves a field and keeps the input of another one the user is still typing', async () => {
    const { container } = mount();

    await answer(0, STORED);
    await showsForms(container, '960');

    const saved = {
      ...STORED,
      window: { forceFullscreen: true, gameResolution: [1280, 540] },
    } satisfies DefaultInstanceSettingsDto;
    commands.editDefaultInstanceSettings.mockResolvedValue(saved);

    type(preLaunchInput(container), 'echo typing');

    const width = widthInput(container)!;
    type(width, '1280');
    width.dispatchEvent(new FocusEvent('blur'));

    await vi.waitFor(() =>
      expect(lastEdit()).toEqual({
        window: { forceFullscreen: true, gameResolution: [1280, 540] },
      }),
    );
    await waitUntil(() => expect(widthInput(container)!.value).toBe('1280'));

    expect(preLaunchInput(container).value).toBe('echo typing');
    expect(state.diagnostics).toEqual([]);
  });

  it('puts the stored value back when the save fails', async () => {
    const { container } = mount();

    await answer(0, STORED);
    await showsForms(container, '960');

    commands.editDefaultInstanceSettings.mockRejectedValue(
      new Error('core refused'),
    );

    const width = widthInput(container)!;
    type(width, '1280');
    width.dispatchEvent(new FocusEvent('blur'));

    // A failed edit reads the stored settings again.
    await answer(1, STORED);
    await waitUntil(() => expect(widthInput(container)!.value).toBe('960'));

    expect(state.outerFallbackShown).toBe(false);
    expect(state.outerErrorShown).toBe(false);
  });

  it('keeps the forms while the settings are asked again, and saves on the latest values', async () => {
    const { client, container } = mount();

    await answer(0, STORED);
    await showsForms(container, '960');

    void client.invalidateQueries({
      queryKey: defaultInstanceSettingsKeys.get(),
    });
    await vi.waitFor(() => expect(calls.count).toBe(2));
    flush();

    expect(hasSkeleton(container)).toBe(false);
    expect(widthInput(container)!.value).toBe('960');

    commands.editDefaultInstanceSettings.mockResolvedValue(STORED);

    const width = widthInput(container)!;
    type(width, '1280');
    width.dispatchEvent(new FocusEvent('blur'));

    await vi.waitFor(() =>
      expect(lastEdit()).toEqual({
        window: { forceFullscreen: true, gameResolution: [1280, 540] },
      }),
    );

    await answer(1, STORED);
    expect(state.diagnostics).toEqual([]);
    expect(state.outerFallbackShown).toBe(false);
  });
});
