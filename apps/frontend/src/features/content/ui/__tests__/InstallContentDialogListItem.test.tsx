import { createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Instance } from '@/features/instance';

import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import type { ContentItem } from '../../model/contentItem';
import type { ContentManager } from '../../model/contentManager';

import { InstallContentDialogListItem } from '../InstallContentDialogListItem';

const queryTest = setupQueryTest();

const item = { id: 'c1', contentType: 'mod' } as ContentItem;
const instance = { id: 'a', name: 'a' } as Instance;

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('InstallContentDialogListItem', () => {
  it('should_offer_no_install_once_the_build_turns_out_incompatible', async () => {
    const [isLoading, setIsLoading] = createSignal(true);
    const manager = {
      installContent: vi.fn(),
      isInstalling: () => false,
      isInstalled: () => false,
    } as unknown as ContentManager;

    const { container } = queryTest.mount(() => (
      <InstallContentDialogListItem
        item={item}
        instance={instance}
        manager={manager}
        checkCompatibilityData={
          isLoading() ? undefined : { a: { isCompatible: false } as never }
        }
        isLoadingCheckCompatibilityData={isLoading()}
      />
    ));
    expect(container.querySelector('button')).not.toBeNull();

    setIsLoading(false);

    await waitUntil(() => expect(container.querySelector('button')).toBeNull());
  });

  it('should_follow_the_manager_when_the_install_starts_and_ends', async () => {
    const [isInstalling, setIsInstalling] = createSignal(false);
    const [isInstalled, setIsInstalled] = createSignal(false);
    const installContent = vi.fn();
    const manager = {
      installContent,
      isInstalling: () => isInstalling(),
      isInstalled: () => isInstalled(),
    } as unknown as ContentManager;

    const { container } = queryTest.mount(() => (
      <InstallContentDialogListItem
        item={item}
        instance={instance}
        manager={manager}
        checkCompatibilityData={{ a: { isCompatible: true } as never }}
      />
    ));
    const button = () => container.querySelector('button')!;

    button().click();
    expect(installContent).toHaveBeenCalledWith(item, 'a');
    expect(button().textContent).toBe('Install');

    setIsInstalling(true);
    await waitUntil(() => expect(button().textContent).toBe('Installing'));
    expect(button().disabled).toBe(true);

    setIsInstalled(true);
    setIsInstalling(false);
    await waitUntil(() => expect(button().textContent).toBe('Installed'));
    expect(button().disabled).toBe(true);
  });
});
