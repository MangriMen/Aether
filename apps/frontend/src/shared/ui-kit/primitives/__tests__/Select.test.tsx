import { render } from '@solidjs/web';
import { createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeLayout, restoreLayout } from '@/test/fakeLayout';
import { rowHeight } from '@/test/virtualRows';
import { waitUntil } from '@/test/waitUntil';

import { Select, SelectContent, SelectItem, SelectTrigger } from '../Select';

type Opt = { id: string };

const makeOptions = (count: number): Opt[] =>
  Array.from({ length: count }, (_, i) => ({ id: `v${i}` }));

let dispose: (() => void) | undefined;

const mountVirtualized = (initial: Opt[]) => {
  const [options, setOptions] = createSignal(initial);

  dispose = render(
    () => (
      <Select<Opt>
        virtualized
        open
        options={options()}
        optionValue='id'
        optionTextValue='id'
        itemComponent={(props) => (
          <SelectItem item={props.item}>{props.item.textValue}</SelectItem>
        )}
      >
        <SelectTrigger aria-label='Version'>x</SelectTrigger>
        <SelectContent
          class='h-42.5'
          virtualized
          options={options()}
          optionValue='id'
          itemComponent={(props) => (
            <SelectItem item={props.item} style={props.style}>
              {props.item.textValue}
            </SelectItem>
          )}
        />
      </Select>
    ),
    document.body,
  );

  return setOptions;
};

const listbox = () =>
  document.body.querySelector<HTMLElement>('[role="listbox"]');

const itemCount = () =>
  document.body.querySelectorAll('[role="option"]').length;

const totalSize = () =>
  Number.parseInt(
    listbox()!
      .firstElementChild!.getAttribute('style')
      ?.match(/height:\s*(\d+)px/)?.[1] ?? '',
    10,
  );

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  fakeLayout();
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  restoreLayout();
});

describe('virtualized SelectContent', () => {
  it('renders only a small window of a large option list', async () => {
    mountVirtualized(makeOptions(1000));
    await tick();

    expect(listbox()).not.toBeNull();
    expect(totalSize()).toBe(1000 * rowHeight());
    expect(itemCount()).toBeGreaterThan(0);
    expect(itemCount()).toBeLessThan(40);
  });

  it('updates the total size and the window when the options change', async () => {
    const setOptions = mountVirtualized(makeOptions(50));
    await tick();

    const before = listbox();
    expect(totalSize()).toBe(50 * rowHeight());

    setOptions(makeOptions(200));
    await tick();

    expect(listbox()).toBe(before);
    expect(totalSize()).toBe(200 * rowHeight());
    expect(itemCount()).toBeLessThan(40);

    setOptions(makeOptions(10));
    await tick();

    expect(listbox()).toBe(before);
    expect(totalSize()).toBe(10 * rowHeight());
  });

  // The only test here that fails when the virtualizer is recreated on option changes.
  it('keeps the scroll position when the options change', async () => {
    const setOptions = mountVirtualized(makeOptions(500));
    await tick();

    const element = listbox()!;
    // A hundred rows down.
    element.scrollTop = 100 * rowHeight();
    element.dispatchEvent(new Event('scroll'));
    await tick();

    const firstIndex = () =>
      Number.parseInt(
        document.body.querySelector('[role="option"]')!.textContent!.slice(1),
        10,
      );

    expect(firstIndex()).toBeGreaterThan(50);

    setOptions(makeOptions(600));
    await tick();

    expect(firstIndex()).toBeGreaterThan(50);
  });
});

describe('SelectContent', () => {
  it('should_close_and_focus_the_trigger_when_tab_is_pressed', async () => {
    const onChange = vi.fn();
    dispose = render(
      () => (
        <Select<string>
          defaultOpen
          options={['a', 'b']}
          onChange={onChange}
          itemComponent={(props) => (
            <SelectItem item={props.item}>{props.item.textValue}</SelectItem>
          )}
        >
          <SelectTrigger aria-label='Letter'>x</SelectTrigger>
          <SelectContent />
        </Select>
      ),
      document.body,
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

    const trigger = document.querySelector('[aria-haspopup="listbox"]');
    await waitUntil(() => expect(listbox()).toBeNull());
    expect(document.activeElement).toBe(trigger);
    expect(onChange).not.toHaveBeenCalled();
  });
});
