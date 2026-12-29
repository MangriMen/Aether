import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';

import { Popover, PopoverContent } from '../Popover';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
});

// The flash itself needs real painting: the content is removed only after every
// animation inside it ends, and without the fill it is drawn whole again until then.
describe('Popover exit animation', () => {
  it('should_hold_the_last_frame_on_the_content', () => {
    dispose = render(
      () => (
        <Popover open>
          <PopoverContent>body</PopoverContent>
        </Popover>
      ),
      document.body,
    );
    flush();

    const animated = document.querySelector('[class*="animate-out"]');

    expect(animated?.className).toContain('data-closed:fill-mode-forwards');
    expect(animated?.className).toContain('data-closed:pointer-events-none');
  });
});
