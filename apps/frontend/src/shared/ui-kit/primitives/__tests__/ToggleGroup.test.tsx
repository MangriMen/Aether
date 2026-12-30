import { render } from '@solidjs/web';
import { createSignal, flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Dialog, DialogContent } from '../Dialog';
import { ToggleGroup, ToggleGroupItem } from '../ToggleGroup';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('ToggleGroup', () => {
  it('should_let_the_dialog_close_when_escape_is_pressed_on_an_item', async () => {
    const onOpenChange = vi.fn();
    const [open, setOpen] = createSignal(false);
    dispose = render(
      () => (
        <>
          {/* As in the app: keys are already handled before the dialog opens. */}
          <ToggleGroup>
            <ToggleGroupItem value='behind'>Behind</ToggleGroupItem>
          </ToggleGroup>
          <Dialog open={open()} onOpenChange={onOpenChange}>
            <DialogContent>
              <ToggleGroup value='first'>
                <ToggleGroupItem value='first'>First</ToggleGroupItem>
              </ToggleGroup>
            </DialogContent>
          </Dialog>
        </>
      ),
      document.body,
    );
    flush();
    setOpen(true);
    flush();
    const item = document.querySelector<HTMLButtonElement>(
      '[role="dialog"] [role="group"] button',
    )!;
    item.focus();

    // The dialog listens for the key only once it has mounted.
    await new Promise((resolve) => setTimeout(resolve, 0));
    onOpenChange.mockClear();

    item.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      }),
    );
    flush();

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
