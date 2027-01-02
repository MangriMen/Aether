import { flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OPENED_IN_APP_STATE } from '@/shared/dialogs';
import { ContextMenuTrigger } from '@/shared/ui-kit';
import { renderWithLanguage } from '@/test/renderWithLanguage';

import type { Instance } from '../../model/instance';

const mocks = vi.hoisted(() => ({
  remove: vi.fn(),
  reveal: vi.fn(),
  navigate: vi.fn(),
  setPinned: vi.fn(),
  pinnedId: null as string | null,
}));

vi.mock('@solidjs/router', () => ({ useNavigate: () => mocks.navigate }));

vi.mock('../../api/pinnedInstance', () => ({
  usePinnedInstanceId: () => ({
    data: () => mocks.pinnedId,
    isLoading: () => false,
  }),
  useSetInstancePinned: () => ({ mutate: mocks.setPinned }),
}));

vi.mock('../../lib/useInstanceActions', () => ({
  useInstanceActions: () => ({
    remove: mocks.remove,
    notifyRemovalBlocked: () => false,
  }),
}));

vi.mock('../../api/revealInExplorer', () => ({
  useRevealInstanceDir: () => ({ mutate: mocks.reveal }),
}));

vi.mock('../../model/runningInstancesContext', () => ({
  useRunningInstancesContext: () => [{}, { get: () => undefined }],
}));

import { InstanceMenu } from '../InstanceMenu';

const UNFINISHED = 'not fully installed';

const buttonsByText = (text: string) =>
  [...document.querySelectorAll('button')].filter((b) =>
    b.textContent.includes(text),
  );

/** Chooses an item in the menu of the instance. */
const chooseInMenu = async (
  name: string,
  installStage: Instance['installStage'] = 'installed',
) => {
  renderWithLanguage(() => (
    <InstanceMenu instance={{ id: 'a', name: 'A', installStage } as Instance}>
      <ContextMenuTrigger as='button'>card</ContextMenuTrigger>
    </InstanceMenu>
  ));

  buttonsByText('card').at(0)?.focus();
  buttonsByText('card')
    .at(0)
    ?.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
    );
  await Promise.resolve();

  [...document.querySelectorAll<HTMLElement>('[role=menuitem]')]
    .find((item) => item.textContent.includes(name))
    ?.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, button: 0 }));
  await Promise.resolve();
  flush();
};

const askToRemove = (installStage: Instance['installStage']) =>
  chooseInMenu('Remove', installStage);

beforeEach(() => {
  // A removal that is still going on.
  mocks.remove.mockReset().mockReturnValue(new Promise(() => {}));
  mocks.reveal.mockReset();
  mocks.navigate.mockReset();
  mocks.setPinned.mockReset();
  mocks.pinnedId = null;
});

describe('InstanceMenu', () => {
  it('opens the folder of the instance', async () => {
    await chooseInMenu('Open folder');

    expect(mocks.reveal.mock.calls).toEqual([['a']]);
  });

  it('should pin the instance when another one is pinned', async () => {
    mocks.pinnedId = 'b';

    await chooseInMenu('Pin');

    await vi.waitFor(() =>
      expect(mocks.setPinned.mock.calls).toEqual([
        [{ id: 'a', isPinned: true }],
      ]),
    );
  });

  it('should take the pin off when the instance is the pinned one', async () => {
    mocks.pinnedId = 'a';

    await chooseInMenu('Unpin');

    await vi.waitFor(() =>
      expect(mocks.setPinned.mock.calls).toEqual([
        [{ id: 'a', isPinned: false }],
      ]),
    );
  });

  it('opens the settings over the current page', async () => {
    await chooseInMenu('Settings');

    await vi.waitFor(() =>
      expect(mocks.navigate.mock.calls).toEqual([
        ['/instance-settings/a', { state: OPENED_IN_APP_STATE }],
      ]),
    );
  });
});

describe('InstanceMenu removal', () => {
  it('says that an instance is not fully installed yet', async () => {
    await askToRemove('installing');

    await vi.waitFor(() =>
      expect(document.body.textContent).toContain(UNFINISHED),
    );
  });

  it('should_keep_the_focus_in_the_question_when_the_menu_has_gone', async () => {
    await askToRemove('installed');

    await vi.waitFor(() =>
      expect(document.activeElement?.textContent).toBe('Cancel'),
    );
    // The menu has given the focus back to the card by then, not after.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(document.activeElement?.textContent).toBe('Cancel');
  });

  it('says nothing of the kind about an installed one', async () => {
    await askToRemove('installed');

    await vi.waitFor(() =>
      expect(document.body.textContent).toContain('permanently deleted'),
    );
    expect(document.body.textContent).not.toContain(UNFINISHED);
  });

  it('closes the confirmation before the removal is over', async () => {
    await askToRemove('installed');
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain('permanently deleted'),
    );

    buttonsByText('Remove').at(-1)?.click();
    flush();

    expect(mocks.remove).toHaveBeenCalledOnce();
    await vi.waitFor(() =>
      expect(document.body.textContent).not.toContain('permanently deleted'),
    );
  });
});
