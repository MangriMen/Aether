import { createRouter, memoryHistory } from '@solidjs/router';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { button, buttonNames } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import type { ContentItem } from '../../model/contentItem';
import type { ContentManager } from '../../model/contentManager';

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  checkCompatibility: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceCommands: {
      ...original.instanceCommands,
      list: mocks.list,
      checkCompatibility: mocks.checkCompatibility,
    },
  };
});

import { InstallContentDialog } from '../InstallContentDialog';

const queryTest = setupQueryTest();

const item = { id: 'c1', name: 'Sodium', contentType: 'mod' } as ContentItem;

const instance = (id: string, name: string) => ({
  id,
  name,
  iconPath: null,
  timePlayed: '0',
});

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  mocks.list
    .mockReset()
    .mockResolvedValue([instance('a', 'Skyblock'), instance('b', 'Vanilla')]);
  mocks.checkCompatibility.mockReset().mockResolvedValue({
    a: { isCompatible: true },
    b: { isCompatible: false },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const open = () => {
  const manager = {
    providerId: () => ({ pluginId: 'p', capabilityId: 'c' }),
    installContent: vi.fn(),
    isInstalling: () => false,
    isInstalled: () => false,
  } as unknown as ContentManager;
  const onOpenChange = vi.fn();
  const Page = () => (
    <InstallContentDialog
      open
      onOpenChange={onOpenChange}
      item={item}
      manager={manager}
    />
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

const installButtons = () =>
  buttonNames(dialog()).filter((name) => name === 'Install');

const listed = () =>
  waitUntil(() => {
    expect(link('Vanilla')).toBeDefined();
    expect(installButtons()).toHaveLength(1);
  });

const search = (value: string) => {
  const input = dialog().querySelector<HTMLInputElement>(
    'input[placeholder="Search instance"]',
  )!;

  input.value = value;
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
  flush();
};

describe('InstallContentDialog', () => {
  it('offers an install only into the instances the content fits', async () => {
    const { manager } = open();

    await listed();
    expect(dialog().textContent).toContain('Install Sodium');

    button(dialog(), 'Install')!.click();

    expect(manager.installContent).toHaveBeenCalledExactlyOnceWith(item, 'a');
  });

  it('narrows the instances by the typed name', async () => {
    open();
    await listed();

    search('van');

    expect(link('Vanilla')).toBeDefined();
    expect(link('Skyblock')).toBeUndefined();

    search('nothing like it');

    expect(dialog().textContent).toContain('No matching instances found');
  });

  it('closes when an instance is opened from it', async () => {
    const { onOpenChange } = open();
    await listed();

    link('Skyblock')!.click();

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('offers a retry when compatibility cannot be checked', async () => {
    mocks.checkCompatibility.mockRejectedValueOnce(new Error('offline'));
    open();

    await waitUntil(() =>
      expect(dialog().textContent).toContain(
        'Unable to get compatibility statistics',
      ),
    );
    expect(link('Skyblock')).toBeUndefined();

    button(dialog(), 'Retry')!.click();

    await listed();
  });
});
