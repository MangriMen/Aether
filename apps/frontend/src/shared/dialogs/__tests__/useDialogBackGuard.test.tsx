import type { DialogRootProps } from '@kobalte/core/dialog';

import { createRouter, useNavigate } from '@solidjs/router';
import { render } from '@solidjs/web';
import { createSignal } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Dialog, DialogContent } from '@/shared/ui-kit';
import { settle } from '@/test/settle';

import { showDialog, useGlobalDialog } from '../globalDialog';
import { GlobalDialogRenderer } from '../GlobalDialogRenderer';
import { useDialogBackGuard } from '../useDialogBackGuard';

const StoreDialog = (props: DialogRootProps) => (
  <Dialog {...props}>
    <DialogContent>store dialog</DialogContent>
  </Dialog>
);

let dispose: (() => void) | undefined;
let navigate: ReturnType<typeof useNavigate>;
let inlineOpen: () => boolean;
let openInline: () => void;

const Probe = () => {
  const [open, setOpen] = createSignal(false);
  inlineOpen = open;
  openInline = () => setOpen(true);
  navigate = useNavigate();
  useDialogBackGuard();

  return (
    <>
      <Dialog open={open()} onOpenChange={setOpen}>
        <DialogContent>inline dialog</DialogContent>
      </Dialog>
      <GlobalDialogRenderer />
    </>
  );
};

// The real history of the window: the guard stops a step through it.
const mount = async () => {
  window.history.replaceState(null, '', '/');
  // The router reads the navigation entry, which the test environment does not provide.
  Object.defineProperty(performance, 'getEntriesByType', {
    configurable: true,
    value: () => [],
  });

  const Router = createRouter({
    routes: [{ path: '/' }, { path: '/page' }, { path: '/other' }],
  });
  dispose = render(
    () => <Router>{() => <Probe />}</Router>,
    document.createElement('div'),
  );
  settle();
  navigate('/page');
  await expectPath('/page');
};

const expectPath = (path: string) =>
  vi.waitFor(() => expect(window.location.pathname).toBe(path));

const shown = () => document.body.textContent ?? '';

const back = () => window.history.back();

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

describe('useDialogBackGuard', () => {
  it('should_close_the_dialogs_from_the_top_before_leaving_the_page', async () => {
    await mount();
    showDialog('first', StoreDialog);
    settle();
    openInline();
    settle();

    back();
    await vi.waitFor(() => expect(inlineOpen()).toBe(false));
    await expectPath('/page');
    expect(shown()).toContain('store dialog');

    back();
    await vi.waitFor(() => expect(shown()).not.toContain('store dialog'));
    await expectPath('/page');

    back();
    await expectPath('/');
  });

  it('should_close_the_store_dialogs_when_the_page_changes', async () => {
    await mount();
    const onOpenChange = vi.fn();
    showDialog('first', StoreDialog, { onOpenChange });
    settle();

    navigate('/page?tab=a');
    await vi.waitFor(() => expect(window.location.search).toBe('?tab=a'));
    expect(onOpenChange).not.toHaveBeenCalled();

    navigate('/other');
    await expectPath('/other');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
