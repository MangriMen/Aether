import type { DialogRootProps } from '@kobalte/core/dialog';

import { createRouter } from '@solidjs/router';
import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  GlobalDialogRenderer,
  useGlobalDialog,
  useModalDialogUrl,
} from '@/shared/dialogs';
import { settle } from '@/test/settle';
import { waitUntil } from '@/test/waitUntil';

vi.mock('../../settings/SettingsDialog', () => ({
  SettingsDialog: (props: DialogRootProps & { urlBound?: boolean }) => (
    <button
      data-testid='dialog'
      data-url-bound={String(props.urlBound === true)}
      onClick={() => props.onOpenChange?.(false)}
    >
      {props.open ? 'open' : ''}
    </button>
  ),
}));

import { useSettingsDialogUrlBridge } from '../useSettingsDialogUrlBridge';

let dispose: (() => void) | undefined;
let modal: ReturnType<typeof useModalDialogUrl>;

const Bridge = () => {
  modal = useModalDialogUrl('settings');
  useSettingsDialogUrlBridge();

  return <GlobalDialogRenderer />;
};

// The real history of the window: the memory one drops the state the bridge closes by.
const mount = (url: string) => {
  window.history.replaceState(null, '', url);
  // The router reads the navigation entry, which the test environment does not provide.
  Object.defineProperty(performance, 'getEntriesByType', {
    configurable: true,
    value: () => [],
  });

  const Router = createRouter({ routes: [{ path: '/' }] });

  const container = document.createElement('div');
  document.body.append(container);
  dispose = render(() => <Router>{() => <Bridge />}</Router>, container);
  settle();

  return () =>
    container.querySelector<HTMLButtonElement>('[data-testid="dialog"]');
};

const expectDialog = (find: ReturnType<typeof mount>, text: string) =>
  waitUntil(() => expect(find()?.textContent ?? '').toBe(text));

const expectSearch = (search: string) =>
  waitUntil(() => expect(window.location.search).toBe(search));

const isKept = () => {
  const [store] = useGlobalDialog();
  return 'global-settings' in store.dialogs;
};

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';

  const [, setStore] = useGlobalDialog();
  setStore((store) => {
    store.dialogs = {};
  });
  settle();
});

describe('useSettingsDialogUrlBridge', () => {
  it('should_open_the_dialog_of_a_url_and_leave_its_page_on_close', async () => {
    const find = mount('/?q=1&modal=settings&tab=storage');
    await expectDialog(find, 'open');
    expect(find()?.dataset.urlBound).toBe('true');
    const { length } = window.history;

    find()?.click();

    await expectSearch('?q=1');
    await expectDialog(find, '');
    expect(window.history).toHaveLength(length);
  });

  it('should_open_again_right_after_a_close', async () => {
    const find = mount('/');
    modal.open();
    await expectDialog(find, 'open');
    find()?.click();
    await expectSearch('');

    modal.open();

    await expectDialog(find, 'open');
    expect(window.location.search).toBe('?modal=settings');
  });

  it('should_drop_a_closed_dialog_and_open_it_anew', async () => {
    const find = mount('/');
    modal.open();
    await expectDialog(find, 'open');
    find()?.click();
    await expectSearch('');

    await waitUntil(() => expect(isKept()).toBe(false));
    modal.open();

    await expectDialog(find, 'open');
  });
});
