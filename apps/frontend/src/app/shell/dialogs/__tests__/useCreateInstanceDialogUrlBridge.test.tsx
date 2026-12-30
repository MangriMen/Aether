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

const exits = vi.hoisted(() => ({}) as CreateInstanceDialogProps);

vi.mock('@/features/instance-create', async (importActual) => ({
  ...(await importActual<object>()),
  CreateInstanceDialog: (
    props: CreateInstanceDialogProps & { urlBound?: boolean },
  ) => {
    Object.assign(exits, {
      onOpenPlugins: () => props.onOpenPlugins?.(),
      onOpenModpacks: () => props.onOpenModpacks?.(),
    });

    return (
      <button
        data-testid='dialog'
        data-url-bound={String(props.urlBound === true)}
        onClick={() => props.onOpenChange?.(false)}
      >
        {props.open ? 'open' : ''}
      </button>
    );
  },
}));

import {
  CREATE_INSTANCE_MODAL,
  type CreateInstanceDialogProps,
} from '@/features/instance-create';

import { useCreateInstanceDialogUrlBridge } from '../useCreateInstanceDialogUrlBridge';

let dispose: (() => void) | undefined;
let modal: ReturnType<typeof useModalDialogUrl>;

const Bridge = () => {
  modal = useModalDialogUrl(CREATE_INSTANCE_MODAL);
  useCreateInstanceDialogUrlBridge();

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

describe('useCreateInstanceDialogUrlBridge', () => {
  it('should_add_one_history_entry_and_step_back_on_close', async () => {
    const find = mount('/?q=1');

    const { length } = window.history;
    modal.open();
    await expectDialog(find, 'open');
    await expectSearch('?q=1&modal=create-instance');
    expect(find()?.dataset.urlBound).toBe('true');
    expect(window.history).toHaveLength(length + 1);

    find()?.click();
    await expectSearch('?q=1');
    await expectDialog(find, '');

    window.history.forward();
    await expectDialog(find, 'open');
  });

  it('should_keep_the_dialog_while_the_settings_are_open_over_it', async () => {
    const find = mount('/');
    modal.open();
    await expectDialog(find, 'open');
    const dialog = find();

    window.history.pushState(null, '', '/?modal=settings');
    window.dispatchEvent(new PopStateEvent('popstate'));
    await expectSearch('?modal=settings');
    settle();
    expect(find()).toBe(dialog);
    expect(find()?.textContent).toBe('open');

    window.history.back();
    await expectSearch('?modal=create-instance');
    await expectDialog(find, 'open');
    expect(find()).toBe(dialog);
  });

  it('should_leave_the_dialog_for_the_plugins_page', async () => {
    const find = mount('/?q=1');
    modal.open();
    await expectDialog(find, 'open');
    const { length } = window.history;

    exits.onOpenPlugins?.();

    await expectSearch('?q=1&modal=settings&tab=plugins');
    await expectDialog(find, '');
    expect(window.history).toHaveLength(length);
  });

  it('should_leave_the_dialog_for_the_modpacks_of_the_catalog', async () => {
    const find = mount('/');
    modal.open();
    await expectDialog(find, 'open');
    const { length } = window.history;

    exits.onOpenModpacks?.();

    await expectSearch('?contentType=modpack');
    expect(window.location.pathname).toBe('/content');
    await expectDialog(find, '');
    expect(window.history).toHaveLength(length);
  });

  it('should_ignore_a_close_that_comes_after_the_dialog_is_gone', async () => {
    mount('/');
    const step = vi.spyOn(window.history, 'go');

    modal.close();
    settle();

    expect(step).not.toHaveBeenCalled();
    expect(window.location.search).toBe('');
    step.mockRestore();
  });
});
