import { render } from '@solidjs/web';
import { createSignal, flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Dialog, DialogContent } from '../Dialog';
import { Tabs, TabsList, TabsTrigger } from '../Tabs';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('Tabs', () => {
  // Fails if the Kobalte patch is lost, for example on an upgrade
  it('selects a tab when the mouse button is released, not when pressed', () => {
    dispose = render(
      () => (
        <Tabs defaultValue='first'>
          <TabsList>
            <TabsTrigger value='first'>First</TabsTrigger>
            <TabsTrigger value='second'>Second</TabsTrigger>
          </TabsList>
        </Tabs>
      ),
      document.body,
    );
    flush();
    const second =
      document.querySelectorAll<HTMLButtonElement>('[role="tab"]')[1]!;

    second.dispatchEvent(
      new PointerEvent('pointerdown', {
        pointerType: 'mouse',
        button: 0,
        bubbles: true,
      }),
    );
    flush();
    expect(second.getAttribute('aria-selected')).toBe('false');

    second.click();
    flush();
    expect(second.getAttribute('aria-selected')).toBe('true');
  });

  it('should_let_the_dialog_close_when_escape_is_pressed_on_a_tab', async () => {
    const onOpenChange = vi.fn();
    const [open, setOpen] = createSignal(false);
    dispose = render(
      () => (
        <>
          {/* As in the app: keys are already handled before the dialog opens. */}
          <Tabs defaultValue='behind'>
            <TabsList>
              <TabsTrigger value='behind'>Behind</TabsTrigger>
            </TabsList>
          </Tabs>
          <Dialog open={open()} onOpenChange={onOpenChange}>
            <DialogContent>
              <Tabs defaultValue='first'>
                <TabsList>
                  <TabsTrigger value='first'>First</TabsTrigger>
                </TabsList>
              </Tabs>
            </DialogContent>
          </Dialog>
        </>
      ),
      document.body,
    );
    flush();
    setOpen(true);
    flush();
    const tab = document.querySelector<HTMLButtonElement>(
      '[role="dialog"] [role="tab"]',
    )!;
    tab.focus();

    // The dialog listens for the key only once it has mounted.
    await new Promise((resolve) => setTimeout(resolve, 0));
    onOpenChange.mockClear();

    tab.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        // Without it `preventDefault` does nothing, and the defect does not show.
        cancelable: true,
      }),
    );
    flush();

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
