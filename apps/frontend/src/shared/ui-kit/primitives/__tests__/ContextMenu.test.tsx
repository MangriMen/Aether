import { render } from '@solidjs/web';
import { afterEach, describe, expect, it } from 'vitest';

import { waitUntil } from '@/test/waitUntil';

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '../ContextMenu';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('ContextMenu', () => {
  it('should_focus_the_first_enabled_item_when_asked_by_the_keyboard', async () => {
    dispose = render(
      () => (
        <ContextMenu>
          <ContextMenuTrigger>card</ContextMenuTrigger>
          <ContextMenuContent>
            <ContextMenuItem disabled>first</ContextMenuItem>
            <ContextMenuItem>second</ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
      ),
      document.body,
    );

    // The menu key and Shift+F10 press no button of the mouse.
    document.body
      .querySelector('[data-closed]')!
      .dispatchEvent(
        new MouseEvent('contextmenu', { button: -1, bubbles: true }),
      );

    await waitUntil(() =>
      expect(document.activeElement?.textContent).toBe('second'),
    );
  });
});
