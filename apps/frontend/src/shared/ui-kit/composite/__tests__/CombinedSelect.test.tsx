import type { JSX } from '@solidjs/web';

import { render } from '@solidjs/web';
import { createSignal, flush } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';

import { SelectItem, SelectTrigger } from '../../primitives/Select';
import { CombinedSelect } from '../CombinedSelect';

type Named = { id: number; name: string };

const NAMED: Named[] = [
  { id: 1, name: 'Alpha' },
  { id: 2, name: 'Beta' },
];

let dispose: (() => void) | undefined;

const mount = (ui: () => JSX.Element) => {
  dispose = render(ui, document.body);
  flush();
};

const trigger = () => document.querySelector<HTMLButtonElement>('button')!;

const triggerText = () => trigger().textContent ?? '';

const open = () => {
  trigger().dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
  );
  trigger().click();
  flush();
};

const choose = (name: string) => {
  const option = [
    ...document.body.querySelectorAll<HTMLElement>('[role="option"]'),
  ].find((item) => item.textContent === name)!;

  option.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
  );
  flush();
};

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('CombinedSelect selected value', () => {
  it.each([
    [
      'the property named by a string optionTextValue',
      'Beta',
      () => (
        <CombinedSelect<Named, never>
          options={NAMED}
          optionValue='id'
          optionTextValue='name'
          value={NAMED[1]}
        />
      ),
    ],
    [
      'the result of a function optionTextValue',
      '#1 Alpha',
      () => (
        <CombinedSelect<Named, never>
          options={NAMED}
          optionValue='id'
          optionTextValue={(option) => `#${option.id} ${option.name}`}
          value={NAMED[0]}
        />
      ),
    ],
    [
      'a primitive string option',
      'two',
      () => (
        <CombinedSelect<string, never> options={['one', 'two']} value='two' />
      ),
    ],
    [
      'the falsy number 0',
      '0',
      () => <CombinedSelect<number, never> options={[0, 1, 2]} value={0} />,
    ],
    [
      'the falsy boolean false',
      'false',
      () => (
        <CombinedSelect<boolean, never> options={[true, false]} value={false} />
      ),
    ],
  ])('shows %s', (_, expected, select) => {
    mount(select);

    expect(triggerText()).toContain(expected);
  });

  it('shows nothing for an empty string option', () => {
    mount(() => <CombinedSelect<string, never> options={['', 'a']} value='' />);

    expect(triggerText().trim()).toBe('');
  });

  it('shows nothing when the selected object lacks the named property', () => {
    mount(() => (
      <CombinedSelect<Partial<Named>, never>
        options={[{ id: 1 }]}
        optionValue='id'
        optionTextValue='name'
        value={{ id: 1 }}
      />
    ));

    expect(triggerText()).not.toContain('undefined');
  });

  it('renders no text when nothing is selected', () => {
    mount(() => (
      <CombinedSelect<Named, never>
        options={NAMED}
        optionValue='id'
        optionTextValue='name'
      />
    ));

    expect(triggerText().trim()).toBe('');
  });
});

describe('CombinedSelect with several values', () => {
  it('should_show_only_the_count_when_there_is_no_placeholder', () => {
    mount(() => (
      <CombinedSelect<Named, never>
        multiple
        options={NAMED}
        optionValue='id'
        optionTextValue='name'
        value={NAMED}
      />
    ));

    expect(triggerText().trim()).toBe('2');
  });

  it('should_show_placeholder_and_count_when_more_than_one_is_chosen', () => {
    mount(() => (
      <CombinedSelect<Named, never>
        multiple
        options={NAMED}
        optionValue='id'
        optionTextValue='name'
        placeholder='Letters'
        value={NAMED}
      />
    ));

    expect(triggerText()).toContain('Letters: 2');
  });

  it('should_stay_open_when_values_are_chosen_one_by_one', () => {
    mount(() => (
      <CombinedSelect<Named, never>
        multiple
        options={NAMED}
        optionValue='id'
        optionTextValue='name'
        placeholder='Letters'
      />
    ));

    open();
    choose('Alpha');

    expect(triggerText()).toContain('Alpha');

    choose('Beta');

    expect(triggerText()).toContain('Letters: 2');
  });
});

describe('CombinedSelect props', () => {
  it('names the button and shows the given text in place of the value', () => {
    mount(() => (
      <CombinedSelect<string, never>
        options={['a']}
        value='a'
        triggerLabel='Letter'
        triggerText='Any letter'
        triggerClass='w-auto'
      />
    ));

    expect(trigger().getAttribute('aria-label')).toBe('Letter');
    expect(triggerText()).toBe('Any letter');
    expect(trigger().classList.contains('w-auto')).toBe(true);
  });

  it('renders custom children in place of the default trigger', () => {
    mount(() => (
      <CombinedSelect<string, never> options={['a']} value='a'>
        <SelectTrigger aria-label='Custom'>custom trigger</SelectTrigger>
      </CombinedSelect>
    ));

    expect(triggerText()).toContain('custom trigger');
    expect(document.querySelectorAll('button')).toHaveLength(1);
  });

  it('follows custom children that change between two elements', () => {
    const [first, setFirst] = createSignal(true);

    mount(() => (
      <CombinedSelect<string, never> options={['a']} value='a'>
        {first() ? (
          <SelectTrigger aria-label='First'>first trigger</SelectTrigger>
        ) : (
          <SelectTrigger aria-label='Second'>second trigger</SelectTrigger>
        )}
      </CombinedSelect>
    ));

    expect(triggerText()).toContain('first trigger');

    setFirst(false);
    flush();

    expect(triggerText()).toContain('second trigger');
    expect(document.querySelectorAll('button')).toHaveLength(1);
  });

  it('puts the class prop on the root element', () => {
    mount(() => (
      <CombinedSelect<string, never>
        class='my-root-class'
        options={['a']}
        value='a'
      />
    ));

    const root = document.querySelector<HTMLElement>('.my-root-class');

    expect(root).not.toBeNull();
    expect(root!.contains(trigger())).toBe(true);
  });

  it('renders textValue in the default item', () => {
    mount(() => (
      <CombinedSelect<Named, never>
        options={NAMED}
        optionValue='id'
        optionTextValue='name'
      />
    ));

    open();

    const items = [...document.body.querySelectorAll('[role="option"]')];

    expect(items.map((item) => item.textContent)).toEqual(['Alpha', 'Beta']);
  });

  it('uses a custom itemComponent when provided', () => {
    mount(() => (
      <CombinedSelect<Named, never>
        options={NAMED}
        optionValue='id'
        optionTextValue='name'
        itemComponent={(props) => (
          <SelectItem item={props.item}>
            custom-{props.item.textValue}
          </SelectItem>
        )}
      />
    ));

    open();

    const items = [...document.body.querySelectorAll('[role="option"]')];

    expect(items.map((item) => item.textContent)).toEqual([
      'custom-Alpha',
      'custom-Beta',
    ]);
  });
});
