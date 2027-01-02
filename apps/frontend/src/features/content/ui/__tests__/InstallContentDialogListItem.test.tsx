import { createSignal } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type { Instance } from '@/features/instance';

import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import type { ContentManager } from '../../model/contentManager';

import { InstallContentDialogListItem } from '../InstallContentDialogListItem';

const queryTest = setupQueryTest();

const instance = {
  id: 'a',
  name: 'a',
  loader: 'fabric',
  gameVersion: '1.21.4',
} as Instance;

describe('InstallContentDialogListItem', () => {
  it('should_warn_on_the_button_once_the_instance_turns_out_unfit', async () => {
    const [reason, setReason] = createSignal<string>();
    const manager = {
      isInstalling: () => false,
      isInstalled: () => false,
    } as unknown as ContentManager;

    const { container } = queryTest.mount(() => (
      <InstallContentDialogListItem
        contentId='c1'
        instance={instance}
        manager={manager}
        reason={reason()}
        onInstall={() => {}}
      />
    ));
    const button = () => container.querySelector('button')!;
    expect(button().getAttribute('aria-label')).toBeNull();

    setReason('Needs Forge');

    await waitUntil(() =>
      expect(button().getAttribute('aria-label')).toBe('Install. Needs Forge'),
    );
    expect(button().disabled).toBe(false);
  });

  it('should_follow_the_manager_when_the_install_starts_and_ends', async () => {
    const [isInstalling, setIsInstalling] = createSignal(false);
    const [isInstalled, setIsInstalled] = createSignal(false);
    const onInstall = vi.fn();
    const manager = {
      isInstalling: () => isInstalling(),
      isInstalled: () => isInstalled(),
    } as unknown as ContentManager;

    const { container } = queryTest.mount(() => (
      <InstallContentDialogListItem
        contentId='c1'
        instance={instance}
        manager={manager}
        onInstall={onInstall}
      />
    ));
    const button = () => container.querySelector('button')!;

    button().click();
    expect(onInstall).toHaveBeenCalledOnce();
    expect(button().textContent).toBe('Install');

    setIsInstalling(true);
    await waitUntil(() => expect(button().textContent).toBe('Installing'));
    expect(button().getAttribute('aria-disabled')).toBe('true');

    setIsInstalled(true);
    setIsInstalling(false);
    await waitUntil(() => expect(button().textContent).toBe('Installed'));
    expect(button().getAttribute('aria-disabled')).toBe('true');
  });
});
