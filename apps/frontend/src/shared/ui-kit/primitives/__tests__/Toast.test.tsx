import { toaster } from '@kobalte/core/toast';
import { render } from '@solidjs/web';
import { createSignal, flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { toastCover } from '../../lib/createToastCover';
import { Dialog, DialogContent, DialogTitle } from '../Dialog';
import { closeToast, showToast, Toaster } from '../Toast';

let dispose: (() => void) | undefined;

const mount = () => {
  dispose = render(() => <Toaster />, document.body);
};

const closeButton = () =>
  document.querySelector<HTMLButtonElement>('[role="status"] button');

/** The descriptions of the toasts that are not folded away, oldest first. */
const shown = () =>
  [...document.querySelectorAll('[role="status"]:not([hidden])')].map(
    (toast) => toast.textContent,
  );

const button = (name: string) =>
  [...document.querySelectorAll('button')].find(
    (el) => el.textContent === name,
  );

const toast = () => document.querySelector<HTMLElement>('[role="status"]');

const press = (target: Element, key: string) =>
  target.dispatchEvent(
    new KeyboardEvent('keydown', { key, code: key, bubbles: true }),
  );

const stubWindowHeight = (isLow: boolean) => {
  vi.stubGlobal('matchMedia', () => ({
    matches: isLow,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
};

afterEach(() => {
  // The store is one for the whole file.
  toaster.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('showToast', () => {
  it('should_change_the_text_of_a_shown_toast_when_what_its_functions_read_changes', async () => {
    const [language, setLanguage] = createSignal('en');
    mount();

    const id = showToast({
      title: () => `title ${language()}`,
      description: () => `description ${language()}`,
      persistent: true,
    });
    await expect
      .poll(() => document.body.textContent)
      .toContain('description en');

    setLanguage('ru');
    flush();

    expect(document.body.textContent).toContain('title ru');
    expect(document.body.textContent).toContain('description ru');
    closeToast(id);
  });

  it('should_tell_when_the_user_closes_the_toast', async () => {
    mount();
    const onDismiss = vi.fn();

    showToast({ description: 'update ready', persistent: true, onDismiss });
    await expect.poll(closeButton).not.toBeNull();
    closeButton()!.click();

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('should_not_tell_when_the_toast_is_closed_by_the_code', async () => {
    mount();
    const onDismiss = vi.fn();

    const id = showToast({
      description: 'update ready',
      persistent: true,
      onDismiss,
    });
    await expect.poll(closeButton).not.toBeNull();
    closeToast(id);
    await expect.poll(closeButton).toBeNull();

    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('should_show_a_new_toast_when_two_errors_are_left_up', async () => {
    mount();

    showToast({ description: 'first error', variant: 'error' });
    showToast({ description: 'second error', variant: 'error' });
    showToast({ description: 'game crashed', variant: 'destructive' });

    await expect.poll(shown).toEqual(['second error', 'game crashed']);
  });

  it('should_count_the_folded_toasts_and_show_them_when_asked', async () => {
    mount();

    for (const description of ['one', 'two', 'three', 'four']) {
      showToast({ description, variant: 'warning' });
    }

    await expect.poll(() => button('2 more')).toBeDefined();
    button('2 more')!.click();

    await expect.poll(shown).toEqual(['one', 'two', 'three', 'four']);
  });

  it('should_fold_the_toasts_back_and_keep_the_focus_on_the_button', async () => {
    mount();

    for (const description of ['one', 'two', 'three']) {
      showToast({ description, variant: 'warning' });
    }

    await expect.poll(() => button('1 more')).toBeDefined();
    button('1 more')!.click();
    await expect.poll(() => button('Collapse')).toBeDefined();

    const collapse = button('Collapse')!;
    collapse.focus();
    collapse.click();

    await expect.poll(shown).toEqual(['two', 'three']);
    expect(document.activeElement).toBe(collapse);
    expect(collapse.textContent).toBe('1 more');
  });

  it('should_drop_an_ordinary_toast_in_time_and_keep_an_error', () => {
    vi.useFakeTimers();
    mount();

    showToast({ description: 'copied', variant: 'success' });
    showToast({ description: 'failed', variant: 'destructive' });
    flush();
    vi.advanceTimersByTime(5900);
    flush();

    expect(shown()).toEqual(['copied', 'failed']);

    vi.advanceTimersByTime(200);
    flush();

    expect(shown()).toEqual(['failed']);
  });

  it('should_drop_a_passing_error_in_time_unless_it_is_under_the_pointer', () => {
    vi.useFakeTimers();
    mount();

    showToast({
      description: 'no folder',
      variant: 'destructive',
      persistent: false,
    });
    flush();
    toast()!.dispatchEvent(new PointerEvent('pointermove', { bubbles: true }));
    flush();
    vi.advanceTimersByTime(20_000);
    flush();

    expect(shown()).toEqual(['no folder']);

    toast()!.parentElement!.parentElement!.dispatchEvent(
      new PointerEvent('pointerleave'),
    );
    flush();
    vi.advanceTimersByTime(6100);
    flush();

    expect(shown()).toEqual([]);
  });

  it('should_show_one_toast_when_the_window_is_low', async () => {
    stubWindowHeight(true);
    mount();

    showToast({ description: 'older', variant: 'error' });
    showToast({ description: 'newer', variant: 'error' });

    await expect.poll(shown).toEqual(['newer']);
    expect(button('1 more')).toBeDefined();
  });

  it('should_keep_a_toast_under_the_pointer_when_new_ones_arrive', async () => {
    mount();
    showToast({ description: 'first', variant: 'error' });
    showToast({ description: 'second', variant: 'error' });
    await expect.poll(shown).toEqual(['first', 'second']);

    toast()!.dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
    flush();
    showToast({ description: 'third', variant: 'error' });
    showToast({ description: 'copied', variant: 'success' });

    // The error goes above the held ones, the ordinary toast waits under "1 more".
    await expect.poll(shown).toEqual(['first', 'second', 'third']);
    await expect.poll(() => button('1 more')).toBeDefined();
    // Counted from the bottom: what came meanwhile is above the held ones.
    const places = [
      ...document.querySelectorAll<HTMLElement>('[role="status"]'),
    ].map((el) => Number(el.style.order));
    expect(places.map((place) => place > 0)).toEqual([
      false,
      false,
      true,
      true,
    ]);

    toast()!.parentElement!.parentElement!.dispatchEvent(
      new MouseEvent('pointerleave'),
    );

    await expect.poll(shown).toEqual(['third', 'copied']);
  });

  it('should_keep_a_focused_toast_when_the_window_is_low', async () => {
    stubWindowHeight(true);
    mount();
    showToast({ description: 'older', variant: 'error' });
    await expect.poll(shown).toEqual(['older']);

    toast()!.focus();
    showToast({ description: 'copied', variant: 'success' });

    await expect.poll(() => button('1 more')).toBeDefined();
    expect(shown()).toEqual(['older']);

    toast()!.blur();

    await expect.poll(shown).toEqual(['copied']);
  });

  it('should_close_only_the_toast_on_escape_when_a_dialog_is_under_it', async () => {
    const onOpenChange = vi.fn();
    const onDismiss = vi.fn();
    dispose = render(
      () => (
        <>
          <Dialog open onOpenChange={onOpenChange}>
            <DialogContent>
              <DialogTitle>settings</DialogTitle>
            </DialogContent>
          </Dialog>
          <Toaster />
        </>
      ),
      document.body,
    );

    showToast({ description: 'failed', variant: 'error', onDismiss });
    await expect.poll(toast).not.toBeNull();
    press(toast()!, 'Escape');

    await expect.poll(toast).toBeNull();
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('should_move_the_focus_to_the_toasts_on_f8', async () => {
    mount();
    showToast({ description: 'failed', variant: 'error' });
    await expect.poll(toast).not.toBeNull();

    press(document.body, 'F8');

    expect(document.activeElement?.contains(toast())).toBe(true);
    expect(document.activeElement).not.toBe(document.body);
  });

  it('should_stay_under_and_out_of_reach_of_a_dialog_that_covers_toasts', async () => {
    const [open, setOpen] = createSignal(true);
    dispose = render(
      () => (
        <>
          <Dialog open={open()} coversToasts>
            <DialogContent>
              <DialogTitle>allow?</DialogTitle>
              <button type='button'>refuse</button>
            </DialogContent>
          </Dialog>
          <Toaster />
        </>
      ),
      document.body,
    );
    showToast({ description: 'failed', variant: 'error' });
    await expect.poll(toast).not.toBeNull();
    const list = toast()!.closest('.fixed')!;
    const before = document.activeElement;

    press(document.body, 'F8');

    expect(toast()!.closest('[inert]')).not.toBeNull();
    expect(list.classList).toContain('z-40');
    expect(document.activeElement).toBe(before);

    setOpen(false);
    flush();

    expect(toast()!.closest('[inert]')).toBeNull();
    expect(list.classList).toContain('z-100');
  });

  it('should_get_the_focus_back_when_the_dialog_it_opened_closes', async () => {
    const [open, setOpen] = createSignal(false);
    const { cover } = toastCover;
    // A browser takes the focus out of what became inert, and may do so before the dialog has it.
    vi.spyOn(toastCover, 'cover').mockImplementation(() => {
      const uncover = cover();
      (document.activeElement as HTMLElement).blur();
      return uncover;
    });
    dispose = render(
      () => (
        <>
          <Dialog open={open()} coversToasts>
            <DialogContent>
              <DialogTitle>allow?</DialogTitle>
            </DialogContent>
          </Dialog>
          <Toaster />
        </>
      ),
      document.body,
    );
    showToast({ description: 'refused', variant: 'error' });
    await expect.poll(closeButton).not.toBeNull();
    closeButton()!.focus();

    setOpen(true);
    flush();
    await expect
      .poll(() => document.activeElement?.closest('[role=dialog]'))
      .toBeTruthy();
    setOpen(false);
    flush();

    await expect.poll(() => document.activeElement).toBe(closeButton());
  });

  it.each([
    ['is given the focus', false],
    ['takes the focus itself', true],
  ])(
    'should_give_the_focus_to_the_toast_in_sight_when_the_one_that_had_it_was_folded_away_and_the_dialog_%s',
    async (_, takesFocus) => {
      stubWindowHeight(true);
      const [open, setOpen] = createSignal(false);
      let deny: HTMLButtonElement | undefined;
      dispose = render(
        () => (
          <>
            <Dialog open={open()} coversToasts>
              <DialogContent>
                <DialogTitle>allow?</DialogTitle>
                <button
                  ref={(button) => {
                    deny = button;
                  }}
                >
                  deny
                </button>
              </DialogContent>
            </Dialog>
            <Toaster />
          </>
        ),
        document.body,
      );
      showToast({ description: 'refused', variant: 'error' });
      await expect.poll(closeButton).not.toBeNull();
      closeButton()!.focus();

      setOpen(true);
      flush();

      if (takesFocus) {
        deny!.focus();
        expect(document.activeElement).toBe(deny);
      }

      showToast({ description: 'crashed', variant: 'error' });
      await expect.poll(shown).toEqual(['crashed']);
      setOpen(false);
      flush();

      await expect
        .poll(
          () => document.activeElement?.closest('[role=status]')?.textContent,
        )
        .toBe('crashed');
    },
  );

  it('should_stay_over_an_ordinary_dialog', async () => {
    dispose = render(
      () => (
        <>
          <Dialog open>
            <DialogContent>
              <DialogTitle>settings</DialogTitle>
            </DialogContent>
          </Dialog>
          <Toaster />
        </>
      ),
      document.body,
    );
    showToast({ description: 'failed', variant: 'error' });
    await expect.poll(toast).not.toBeNull();

    expect(toast()!.closest('[inert]')).toBeNull();
    expect(toast()!.closest('.fixed')!.classList).toContain('z-100');
  });
});
