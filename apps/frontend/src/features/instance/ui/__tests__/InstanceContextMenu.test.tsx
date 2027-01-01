import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ContextMenuTrigger } from '@/shared/ui-kit';

import type { InstanceContextMenuProps } from '../InstanceContextMenu';

import { InstanceContextMenu } from '../InstanceContextMenu';

vi.mock('@/shared/i18n', () => ({
  useTranslation: () => [{ t: (key: string) => key }],
}));

vi.mock('../../api/pinnedInstance', () => ({
  usePinnedInstanceId: () => ({ data: () => null, isLoading: () => false }),
}));

const MENU = { instanceId: 'a', onTogglePin: () => {} };

let dispose: (() => void) | undefined;

/** Opens the menu and tells its items, the disabled ones marked. */
const openMenu = async (props: InstanceContextMenuProps) => {
  dispose = render(
    () => (
      <InstanceContextMenu {...props}>
        <ContextMenuTrigger>card</ContextMenuTrigger>
      </InstanceContextMenu>
    ),
    document.body,
  );

  document.body
    .querySelector('[data-closed]')
    ?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));

  const items = () => [...document.querySelectorAll('[role="menuitem"]')];

  await expect.poll(() => items().length).toBeGreaterThan(0);

  return items().map(
    (item) =>
      `${item.textContent}${item.hasAttribute('data-disabled') ? ' (off)' : ''}`,
  );
};

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('InstanceContextMenu', () => {
  it('keeps the folder and the settings at hand during a launch', async () => {
    await expect(
      openMenu({
        ...MENU,
        launchControl: 'stop',
        isLoading: true,
        isLaunching: true,
      }),
    ).resolves.toEqual([
      'instance.stop',
      'instance.pin',
      'instance.openFolder',
      'instance.settings',
      'common.remove (off)',
    ]);
  });

  it('offers nothing while the instance is being removed', async () => {
    await expect(
      openMenu({ ...MENU, launchControl: 'blocked', isLoading: true }),
    ).resolves.toEqual([
      'instance.launch (off)',
      'instance.pin (off)',
      'instance.openFolder (off)',
      'instance.settings (off)',
      'common.remove (off)',
    ]);
  });
});
