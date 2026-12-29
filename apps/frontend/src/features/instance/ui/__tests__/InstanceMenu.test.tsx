import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Instance } from '@/features/instance';

import { OPENED_IN_APP_STATE } from '@/shared/dialogs';
import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';
import { ContextMenuTrigger } from '@/shared/ui-kit';

const mocks = vi.hoisted(() => ({
  remove: vi.fn(),
  reveal: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock('@solidjs/router', () => ({ useNavigate: () => mocks.navigate }));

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

let dispose: (() => void) | undefined;

const buttonsByText = (text: string) =>
  [...document.querySelectorAll('button')].filter((b) =>
    b.textContent.includes(text),
  );

/** Chooses an item in the menu of the instance. */
const chooseInMenu = async (
  name: string,
  installStage: Instance['installStage'] = 'installed',
) => {
  const container = document.createElement('div');
  document.body.append(container);

  dispose = render(
    () => (
      <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
        <InstanceMenu
          instance={{ id: 'a', name: 'A', installStage } as Instance}
        >
          <ContextMenuTrigger as='button'>card</ContextMenuTrigger>
        </InstanceMenu>
      </I18nProvider>
    ),
    container,
  );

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
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('InstanceMenu', () => {
  it('opens the folder of the instance', async () => {
    await chooseInMenu('Open folder');

    expect(mocks.reveal.mock.calls).toEqual([['a']]);
  });

  it('opens the settings over the current page', async () => {
    await chooseInMenu('Settings');

    expect(mocks.navigate.mock.calls).toEqual([
      ['/instance-settings/a', { state: OPENED_IN_APP_STATE }],
    ]);
  });
});

describe('InstanceMenu removal', () => {
  it('says that an instance is not fully installed yet', async () => {
    await askToRemove('installing');

    expect(document.body.textContent).toContain(UNFINISHED);
  });

  it('says nothing of the kind about an installed one', async () => {
    await askToRemove('installed');

    expect(document.body.textContent).toContain('permanently erased');
    expect(document.body.textContent).not.toContain(UNFINISHED);
  });

  it('closes the confirmation before the removal is over', async () => {
    await askToRemove('installed');

    buttonsByText('Remove').at(-1)?.click();
    flush();

    expect(mocks.remove).toHaveBeenCalledOnce();
    await vi.waitFor(() =>
      expect(document.body.textContent).not.toContain('permanently erased'),
    );
  });
});
