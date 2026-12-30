import { render } from '@solidjs/web';
import { createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeLayout, restoreLayout } from '@/test/fakeLayout';
import { rowHeight } from '@/test/virtualRows';

import {
  Combobox,
  ComboboxContent,
  ComboboxControl,
  ComboboxInput,
  ComboboxItem,
  ComboboxTrigger,
} from '../Combobox';
import { UiKitLabelsProvider } from '../UiKitLabels';

const makeOptions = (count: number): string[] =>
  Array.from({ length: count }, (_, i) => `v${i}`);

let dispose: (() => void) | undefined;

const mount = (
  initial: string[],
  virtualized: boolean,
  onMouseDown?: (event: MouseEvent) => void,
) => {
  const [options, setOptions] = createSignal(initial);

  dispose = render(
    () => (
      <Combobox<string>
        virtualized={virtualized}
        open
        options={options()}
        itemComponent={(props) => (
          <ComboboxItem item={props.item}>{props.item.rawValue}</ComboboxItem>
        )}
      >
        <ComboboxControl aria-label='Version'>
          <ComboboxInput />
          <ComboboxTrigger />
        </ComboboxControl>
        <ComboboxContent<string>
          class='h-42.5'
          virtualized={virtualized}
          onMouseDown={onMouseDown}
          itemComponent={(props) => (
            <ComboboxItem item={props.item} style={props.style}>
              {props.item.rawValue}
            </ComboboxItem>
          )}
        />
      </Combobox>
    ),
    document.body,
  );

  return setOptions;
};

const input = () => document.body.querySelector<HTMLInputElement>('input')!;

const listbox = () =>
  document.body.querySelector<HTMLElement>('[role="listbox"]');

const itemTexts = () =>
  [...document.body.querySelectorAll('[role="option"]')].map(
    (item) => item.textContent,
  );

const totalSize = () =>
  Number.parseInt(
    listbox()!
      .firstElementChild!.getAttribute('style')
      ?.match(/height:\s*(\d+)px/)?.[1] ?? '',
    10,
  );

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

const type = async (text: string) => {
  input().value = text;
  input().dispatchEvent(new InputEvent('input', { bubbles: true }));
  await tick();
};

beforeEach(() => {
  fakeLayout();
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  restoreLayout();
});

describe('Combobox', () => {
  it('draws every option when it is not virtualized', async () => {
    mount(makeOptions(60), false);
    await tick();

    expect(itemTexts()).toHaveLength(60);
  });

  // A press that moved the focus would apply the typed name before the choice.
  it('keeps the focus guard when the caller passes its own handler', async () => {
    const onMouseDown = vi.fn();
    mount(makeOptions(3), false, onMouseDown);
    await tick();

    const event = new MouseEvent('mousedown', {
      bubbles: true,
      cancelable: true,
    });
    // The content around the list: the list has a guard of its own.
    listbox()!.parentElement!.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(onMouseDown).toHaveBeenCalled();
  });
});

describe('Combobox words for a screen reader', () => {
  it('should_name_the_button_and_the_list_with_the_labels_of_the_app', async () => {
    dispose = render(
      () => (
        <UiKitLabelsProvider
          labels={{ showSuggestions: 'Показать', suggestions: 'Варианты' }}
        >
          <Combobox<string>
            open
            options={['a']}
            itemComponent={(props) => (
              <ComboboxItem item={props.item}>
                {props.item.rawValue}
              </ComboboxItem>
            )}
          >
            <ComboboxControl aria-label='Version'>
              <ComboboxInput />
              <ComboboxTrigger />
            </ComboboxControl>
            <ComboboxContent<string> />
          </Combobox>
        </UiKitLabelsProvider>
      ),
      document.body,
    );
    await tick();

    expect(document.querySelector('button')!.getAttribute('aria-label')).toBe(
      'Показать',
    );
    expect(listbox()!.getAttribute('aria-label')).toBe('Варианты');
  });
});

describe('virtualized ComboboxContent', () => {
  it('draws only a small window of a large option list', async () => {
    mount(makeOptions(1000), true);
    await tick();

    expect(totalSize()).toBe(1000 * rowHeight());
    expect(itemTexts().length).toBeGreaterThan(0);
    expect(itemTexts().length).toBeLessThan(40);
    expect(itemTexts()[0]).toBe('v0');
  });

  it('follows the options when they change', async () => {
    const setOptions = mount(makeOptions(50), true);
    await tick();

    const before = listbox();
    expect(totalSize()).toBe(50 * rowHeight());

    setOptions(makeOptions(200));
    await tick();

    expect(listbox()).toBe(before);
    expect(totalSize()).toBe(200 * rowHeight());
    expect(itemTexts().length).toBeLessThan(40);

    setOptions(makeOptions(10));
    await tick();

    expect(totalSize()).toBe(10 * rowHeight());
  });

  it('draws only the options the typed text keeps', async () => {
    mount(makeOptions(1000), true);
    await tick();

    await type('v99');

    // v99, v990..v999
    expect(totalSize()).toBe(11 * rowHeight());
    expect(itemTexts().every((text) => text!.startsWith('v99'))).toBe(true);

    await type('');

    expect(totalSize()).toBe(1000 * rowHeight());
  });
});
