import type { DialogRootProps } from '@kobalte/core/dialog';

import { createRouter, useNavigate } from '@solidjs/router';
import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  GlobalDialogRenderer,
  OPENED_IN_APP_STATE,
  useGlobalDialog,
} from '@/shared/dialogs';
import { settle } from '@/test/settle';

vi.mock('@/features/instance-edit', () => ({
  InstanceSettingsDialog: (
    props: DialogRootProps & {
      instanceId: string;
      urlBound?: boolean;
      onRemoved?: () => void;
    },
  ) => (
    <button
      data-testid='dialog'
      data-url-bound={String(props.urlBound === true)}
      onClick={() => props.onOpenChange?.(false)}
      onDblClick={() => props.onRemoved?.()}
    >
      {props.open ? props.instanceId : ''}
    </button>
  ),
}));

import { useInstanceSettingsDialogUrlBridge } from '../useInstanceSettingsDialogUrlBridge';

let dispose: (() => void) | undefined;
let navigate: ReturnType<typeof useNavigate>;

const Bridge = () => {
  navigate = useNavigate();
  useInstanceSettingsDialogUrlBridge();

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

  const Router = createRouter({
    routes: [
      { path: '/' },
      { path: '/instance-settings/:id' },
      { path: '/instances/:id' },
      { path: '/instances/:id/settings' },
    ],
  });

  const container = document.createElement('div');
  document.body.append(container);
  dispose = render(() => <Router>{() => <Bridge />}</Router>, container);
  settle();

  return () =>
    container.querySelector<HTMLButtonElement>('[data-testid="dialog"]');
};

const expectDialog = (find: ReturnType<typeof mount>, text: string) =>
  vi.waitFor(() => expect(find()?.textContent ?? '').toBe(text));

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

describe('useInstanceSettingsDialogUrlBridge', () => {
  it('should_step_back_on_close_and_reopen_on_forward_when_opened_in_app', async () => {
    const find = mount('/instances/a%20b');

    navigate('/instances/a%20b/settings', { state: OPENED_IN_APP_STATE });
    await expectDialog(find, 'a b');
    expect(find()?.dataset.urlBound).toBe('true');

    find()?.click();
    await vi.waitFor(() =>
      expect(window.location.pathname).toBe('/instances/a%20b'),
    );
    await expectDialog(find, '');

    window.history.forward();
    await expectDialog(find, 'a b');
  });

  it('should_go_home_when_the_instance_is_removed_from_the_settings_over_home', async () => {
    const find = mount('/instance-settings/a');
    await expectDialog(find, 'a');

    find()?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));

    await vi.waitFor(() => expect(window.location.pathname).toBe('/'));
    await expectDialog(find, '');
  });

  it.each([
    ['/instances/a/settings', '/instances/a'],
    ['/instance-settings/a', '/'],
  ])(
    'should_replace_%s_with_the_page_under_it_when_closed_after_a_deeplink',
    async (url, underlying) => {
      const find = mount(url);
      await expectDialog(find, 'a');
      const { length } = window.history;

      find()?.click();

      await vi.waitFor(() => expect(window.location.pathname).toBe(underlying));
      await expectDialog(find, '');
      expect(window.history).toHaveLength(length);
    },
  );
});
