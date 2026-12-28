import type { DialogRootProps } from '@kobalte/core/dialog';

import { createRouter } from '@solidjs/router';
import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  GlobalDialogRenderer,
  showDialog,
  useGlobalDialog,
} from '@/shared/dialogs';
import { settle } from '@/test/settle';
import { waitUntil } from '@/test/waitUntil';

const stub = vi.hoisted(() => (name: string) => (props: DialogRootProps) => (
  <span>{props.open ? name : ''}</span>
));

vi.mock('../../settings/SettingsDialog', () => ({
  SettingsDialog: stub('app settings'),
}));
vi.mock('@/features/instance-create', async (importActual) => ({
  ...(await importActual<object>()),
  CreateInstanceDialog: stub('new instance'),
}));
vi.mock('@/features/instance-edit', () => ({
  InstanceSettingsDialog: stub('instance settings'),
}));

import { CREATE_INSTANCE_MODAL } from '@/features/instance-create';

import { DialogUrlBridge } from '../DialogUrlBridge';

let dispose: (() => void) | undefined;

const mount = (url: string) => {
  window.history.replaceState(null, '', url);
  // The router reads the navigation entry, which the test environment does not provide.
  Object.defineProperty(performance, 'getEntriesByType', {
    configurable: true,
    value: () => [],
  });

  const Router = createRouter({
    routes: [{ path: '/' }, { path: '/instances/:id/settings' }],
  });

  const container = document.createElement('div');
  document.body.append(container);
  dispose = render(
    () => (
      <Router>
        {() => (
          <>
            <DialogUrlBridge />
            <GlobalDialogRenderer />
          </>
        )}
      </Router>
    ),
    container,
  );
  settle();
};

const expectShown = (text: string) =>
  waitUntil(() => expect(document.body.textContent).toContain(text));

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

describe('DialogUrlBridge', () => {
  it.each([
    ['/?modal=settings', 'app settings'],
    [`/?modal=${CREATE_INSTANCE_MODAL}`, 'new instance'],
    ['/instances/a/settings', 'instance settings'],
  ])('should_open_the_dialog_of_%s', async (url, dialog) => {
    mount(url);

    await expectShown(dialog);
  });

  it('should_close_the_dialogs_without_a_url_when_the_page_changes', async () => {
    mount('/instances/a/settings');
    await expectShown('instance settings');
    const onOpenChange = vi.fn();
    showDialog('store', () => null, { onOpenChange });
    settle();

    window.history.pushState(null, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate'));

    await waitUntil(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });
});
