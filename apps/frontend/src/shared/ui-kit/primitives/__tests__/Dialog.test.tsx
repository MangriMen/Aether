import { render } from '@solidjs/web';
import { createSignal, flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Dialog, DialogContent } from '../Dialog';
import { UiKitLabelsProvider } from '../UiKitLabels';

const KEY = 'test:dialog-width';

let dispose: (() => void) | undefined;

const mount = () => {
  dispose = render(
    () => (
      <Dialog open>
        <DialogContent
          resizable
          resizeStorageKey={KEY}
          defaultWidth={500}
          minWidth={300}
        >
          body
        </DialogContent>
      </Dialog>
    ),
    document.body,
  );
  flush();
};

const edges = () =>
  [...document.querySelectorAll<HTMLElement>('[role="separator"]')] as [
    HTMLElement,
    HTMLElement,
  ];

const content = () => document.querySelector<HTMLElement>('[role="dialog"]')!;

const drag = (edge: HTMLElement, from: number, to: number, button = 0) => {
  const init = { bubbles: true, pointerId: 1, button };
  edge.dispatchEvent(new MouseEvent('pointerdown', { ...init, clientX: from }));
  edge.dispatchEvent(new MouseEvent('pointermove', { ...init, clientX: to }));
  edge.dispatchEvent(new MouseEvent('pointerup', { ...init, clientX: to }));
  flush();
};

beforeEach(() => {
  localStorage.clear();
  HTMLElement.prototype.setPointerCapture = () => {};
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('DialogContent', () => {
  it('should_name_its_close_button_with_the_label_of_the_app', () => {
    dispose = render(
      () => (
        <UiKitLabelsProvider labels={{ close: 'Закрыть' }}>
          <Dialog open>
            <DialogContent>body</DialogContent>
          </Dialog>
        </UiKitLabelsProvider>
      ),
      document.body,
    );
    flush();

    expect(
      document
        .querySelector('[role="dialog"] button')!
        .getAttribute('aria-label'),
    ).toBe('Закрыть');
  });
});

describe('resizable DialogContent', () => {
  it('starts at the default width', () => {
    mount();

    expect(content().style.width).toBe('500px');
  });

  it('grows on both sides when an edge is dragged outwards', () => {
    mount();
    const [left, right] = edges();

    drag(right, 100, 150);
    expect(content().style.width).toBe('600px');

    drag(left, 100, 50);
    expect(content().style.width).toBe('700px');
  });

  it('does not shrink below the minimum', () => {
    mount();

    drag(edges()[1], 100, -500);

    expect(content().style.width).toBe('300px');
  });

  it('keeps the width and resets it on double click', () => {
    mount();
    const [, right] = edges();

    drag(right, 100, 150);
    expect(localStorage.getItem(KEY)).toBe('600');

    right.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    flush();
    expect(content().style.width).toBe('500px');
    expect(localStorage.getItem(KEY)).toBe('500');
  });

  it.each([1, 2])(
    'should_not_resize_when_an_edge_is_dragged_with_button_%i',
    (button) => {
      mount();

      drag(edges()[1], 100, 150, button);

      expect(content().style.width).toBe('500px');
    },
  );

  it('has no edges when it is not resizable', () => {
    dispose = render(
      () => (
        <Dialog open>
          <DialogContent>body</DialogContent>
        </Dialog>
      ),
      document.body,
    );

    expect(edges()).toHaveLength(0);
  });
});

// The flash itself needs real painting: a layer is removed a frame or more after its exit
// animation ends, and without the fill it is drawn whole again in between.
describe('Dialog exit animation', () => {
  it('should_hold_the_last_frame_on_the_content_and_the_overlay', () => {
    mount();

    const animated = [...document.querySelectorAll('[class*="animate-out"]')];

    expect(animated).toHaveLength(2);

    for (const layer of animated) {
      expect(layer.className).toContain('data-closed:fill-mode-forwards');
    }
  });
});

describe('DialogContent outside press', () => {
  const press = async (
    button: number,
    inTitleBar = false,
    onPointerDownOutside?: () => void,
  ) => {
    const onOpenChange = vi.fn();
    dispose = render(
      () => (
        <>
          <div data-ignore-outside-click={inTitleBar || undefined}>
            <span id='outside'>outside</span>
          </div>
          <Dialog open onOpenChange={onOpenChange}>
            <DialogContent onPointerDownOutside={onPointerDownOutside}>
              body
            </DialogContent>
          </Dialog>
        </>
      ),
      document.body,
    );
    flush();
    // The dialog starts listening for outside presses a tick after it is shown.
    await new Promise((resolve) => setTimeout(resolve));

    document
      .getElementById('outside')!
      .dispatchEvent(
        new PointerEvent('pointerdown', { bubbles: true, button }),
      );
    flush();

    return onOpenChange;
  };

  it('should_close_when_the_main_button_is_pressed_outside', async () => {
    expect(await press(0)).toHaveBeenCalledWith(false);
  });

  it.each([3, 4])(
    'should_stay_open_when_the_mouse_navigation_button_%i_is_pressed',
    async (button) => {
      expect(await press(button)).not.toHaveBeenCalled();
    },
  );

  it('should_stay_open_when_pressed_inside_a_marked_area', async () => {
    expect(await press(0, true)).not.toHaveBeenCalled();
  });

  it('should_keep_the_guard_when_the_caller_passes_its_own_handler', async () => {
    const onPointerDownOutside = vi.fn();

    expect(await press(3, false, onPointerDownOutside)).not.toHaveBeenCalled();
    expect(onPointerDownOutside).toHaveBeenCalled();
  });
});

describe('DialogContent focus', () => {
  const mountControlled = (onCloseAutoFocus?: (e: Event) => void) => {
    const [open, setOpen] = createSignal(false);

    dispose = render(
      () => (
        <>
          <button id='opener'>open</button>
          <Dialog open={open()} onOpenChange={setOpen}>
            <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
              body
            </DialogContent>
          </Dialog>
        </>
      ),
      document.body,
    );

    const opener = document.getElementById('opener') as HTMLButtonElement;
    opener.focus();

    return { opener, setOpen };
  };

  it('should_return_focus_to_the_opener_when_the_dialog_is_closed', async () => {
    const { opener, setOpen } = mountControlled();

    // Focus moves after the open and close settle, later under load than any fixed wait.
    setOpen(true);
    await vi.waitFor(() => expect(document.activeElement).not.toBe(opener));

    setOpen(false);

    await vi.waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it('should_leave_focus_alone_when_the_caller_prevents_close_autofocus', async () => {
    const onCloseAutoFocus = vi.fn((e: Event) => e.preventDefault());
    const { opener, setOpen } = mountControlled(onCloseAutoFocus);

    setOpen(true);
    await vi.waitFor(() => expect(document.activeElement).not.toBe(opener));
    setOpen(false);
    await vi.waitFor(() => expect(onCloseAutoFocus).toHaveBeenCalled());

    expect(document.activeElement).not.toBe(opener);
  });
});
