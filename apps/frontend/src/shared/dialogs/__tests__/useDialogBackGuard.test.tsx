import type { DialogRootProps } from '@kobalte/core/dialog';

import { createRouter, useNavigate } from '@solidjs/router';
import { render } from '@solidjs/web';
import { createSignal } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Dialog, DialogContent } from '@/shared/ui-kit';
import { settle } from '@/test/settle';
import { waitUntil } from '@/test/waitUntil';

import { showDialog, showUrlDialog, useGlobalDialog } from '../globalDialog';
import { GlobalDialogRenderer } from '../GlobalDialogRenderer';
import { useDialogBackGuard } from '../useDialogBackGuard';

const StoreDialog = (props: DialogRootProps) => (
  <Dialog {...props}>
    <DialogContent>store dialog</DialogContent>
  </Dialog>
);

const UrlDialog = (props: DialogRootProps) => (
  <Dialog {...props}>
    <DialogContent>url dialog</DialogContent>
  </Dialog>
);

const showStubUrlDialog = (onOpenChange: (open: boolean) => void) =>
  showUrlDialog('url', UrlDialog, { onOpenChange });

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
  waitUntil(() => expect(window.location.pathname).toBe(path));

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
    await waitUntil(() => expect(inlineOpen()).toBe(false));
    await expectPath('/page');
    expect(shown()).toContain('store dialog');

    back();
    await waitUntil(() => expect(shown()).not.toContain('store dialog'));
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
    await waitUntil(() => expect(window.location.search).toBe('?tab=a'));
    expect(onOpenChange).not.toHaveBeenCalled();

    navigate('/other');
    await expectPath('/other');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('should_close_only_the_dialogs_without_a_url_when_the_page_changes', async () => {
    await mount();
    const onUrlOpenChange = vi.fn();
    const onOpenChange = vi.fn();
    showStubUrlDialog(onUrlOpenChange);
    showDialog('first', StoreDialog, { onOpenChange });
    settle();

    navigate('/other');
    await expectPath('/other');

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onUrlOpenChange).not.toHaveBeenCalled();
    expect(shown()).toContain('url dialog');
  });

  it('should_step_back_in_history_when_a_url_dialog_is_on_top', async () => {
    await mount();
    const onUrlOpenChange = vi.fn();
    showDialog('first', StoreDialog);
    settle();
    showStubUrlDialog(onUrlOpenChange);
    settle();

    back();
    await expectPath('/');

    expect(onUrlOpenChange).not.toHaveBeenCalled();
  });

  it('should_close_only_the_dialog_over_a_url_dialog_on_back', async () => {
    await mount();
    const onUrlOpenChange = vi.fn();
    showStubUrlDialog(onUrlOpenChange);
    settle();
    showDialog('first', StoreDialog);
    settle();

    back();
    await waitUntil(() => expect(shown()).not.toContain('store dialog'));
    await expectPath('/page');

    expect(shown()).toContain('url dialog');
    expect(onUrlOpenChange).not.toHaveBeenCalled();
  });

  it('should_keep_a_dialog_on_top_of_a_url_dialog_shown_again', async () => {
    await mount();
    showStubUrlDialog(vi.fn());
    settle();
    showDialog('first', StoreDialog);
    settle();
    const onUrlOpenChange = vi.fn();
    showStubUrlDialog(onUrlOpenChange);
    settle();

    back();
    await waitUntil(() => expect(shown()).not.toContain('store dialog'));
    await expectPath('/page');

    expect(onUrlOpenChange).not.toHaveBeenCalled();
  });

  it('should_keep_the_dialog_order_when_a_covered_dialog_is_shown_again', async () => {
    await mount();
    const onCoveredOpenChange = vi.fn();
    const onTopOpenChange = vi.fn();
    showDialog('covered', StoreDialog);
    settle();
    showDialog('top', StoreDialog, { onOpenChange: onTopOpenChange });
    settle();
    showDialog('covered', StoreDialog, { onOpenChange: onCoveredOpenChange });
    settle();

    back();
    await waitUntil(() => expect(onTopOpenChange).toHaveBeenCalledWith(false));

    expect(onCoveredOpenChange).not.toHaveBeenCalled();
  });

  it('should_leave_a_url_dialog_that_failed_to_render_to_the_history_step', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await mount();
    const onOpenChange = vi.fn();
    showUrlDialog(
      'url',
      (): never => {
        throw new Error('broken');
      },
      { onOpenChange },
    );
    settle();

    back();
    await expectPath('/');
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
