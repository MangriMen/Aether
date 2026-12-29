import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';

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
});
