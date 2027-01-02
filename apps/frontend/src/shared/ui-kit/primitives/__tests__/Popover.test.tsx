import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';

import { waitUntil } from '@/test/waitUntil';

import { Popover, PopoverContent, PopoverTrigger } from '../Popover';
import { Select, SelectContent, SelectItem, SelectTrigger } from '../Select';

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

describe('Popover Tab', () => {
  it('should_close_and_focus_the_trigger_when_tab_leaves_the_content', async () => {
    dispose = render(
      () => (
        <Popover>
          <PopoverTrigger>Open</PopoverTrigger>
          <PopoverContent>
            <button>first</button>
            <button>last</button>
          </PopoverContent>
        </Popover>
      ),
      document.body,
    );
    flush();
    const trigger = document.querySelector('button')!;
    const content = () => document.querySelector('[role="dialog"]');
    trigger.click();
    await waitUntil(() => expect(content()).not.toBeNull());
    const last = content()!.querySelectorAll('button')[1]!;
    last.focus();

    last.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Tab',
        bubbles: true,
        cancelable: true,
      }),
    );

    await waitUntil(() => expect(content()).toBeNull());
    expect(document.activeElement).toBe(trigger);
  });

  it('should_stay_open_when_tab_closes_a_select_inside', async () => {
    dispose = render(
      () => (
        <Popover>
          <PopoverTrigger>Open</PopoverTrigger>
          <PopoverContent>
            <Select<string>
              options={['a', 'b']}
              itemComponent={(props) => (
                <SelectItem item={props.item}>
                  {props.item.textValue}
                </SelectItem>
              )}
            >
              <SelectTrigger aria-label='Letter'>x</SelectTrigger>
              <SelectContent />
            </Select>
          </PopoverContent>
        </Popover>
      ),
      document.body,
    );
    flush();
    document.querySelector('button')!.click();
    const selectTrigger = () =>
      document.querySelector<HTMLElement>('[aria-haspopup="listbox"]');
    const listbox = () => document.querySelector('[role="listbox"]');
    await waitUntil(() => expect(selectTrigger()).not.toBeNull());

    selectTrigger()!.focus();
    selectTrigger()!.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
      }),
    );
    await waitUntil(() => expect(listbox()).not.toBeNull());
    const option = document.querySelector<HTMLElement>('[role="option"]')!;
    option.focus();

    option.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Tab',
        bubbles: true,
        cancelable: true,
      }),
    );

    await waitUntil(() => expect(listbox()).toBeNull());
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(document.activeElement).toBe(selectTrigger());
  });
});
