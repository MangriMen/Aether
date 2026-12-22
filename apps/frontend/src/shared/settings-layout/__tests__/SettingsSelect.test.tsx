import { render } from '@solidjs/web';
import { createSignal } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Option } from '@/shared/ui-kit';

import { chooseOption } from '@/test/select';
import { waitUntil } from '@/test/waitUntil';

import { SettingsEntry } from '../SettingsEntry';
import { SettingsSelect } from '../SettingsSelect';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

const EN: Option<string>[] = [
  { value: 'a', name: 'Alpha' },
  { value: 'b', name: 'Beta' },
];
const DE: Option<string>[] = [
  { value: 'a', name: 'Anton' },
  { value: 'b', name: 'Berta' },
];

const trigger = () =>
  document.querySelector<HTMLButtonElement>('button[aria-haspopup="listbox"]')!;

const names = () =>
  trigger()
    .getAttribute('aria-labelledby')!
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent);

// The owner never takes a pick: what is shown must stay what it gives.
const mount = (initial: string, labelledBy?: string) => {
  const [value, setValue] = createSignal(initial);
  const [options, setOptions] = createSignal(EN);
  const onChange = vi.fn<(value: string) => void>();
  const onClick = vi.fn<() => void>();
  const container = document.createElement('div');
  document.body.append(container);

  dispose = render(
    () => (
      <SettingsEntry title='Letter'>
        <span id='own-label'>Own label</span>
        <SettingsSelect
          options={options()}
          value={value()}
          onChange={onChange}
          onClick={onClick}
          aria-labelledby={labelledBy}
        />
      </SettingsEntry>
    ),
    container,
  );

  return { setValue, setOptions, onChange, onClick };
};

describe('SettingsSelect', () => {
  it('should_name_the_trigger_after_the_settings_entry', async () => {
    mount('a');

    await waitUntil(() => expect(names()).toContain('Letter'));
  });

  it('should_name_the_trigger_after_the_given_label', async () => {
    mount('a', 'own-label');

    await waitUntil(() => expect(names()).toContain('Own label'));
    expect(names()).not.toContain('Letter');
  });

  it('should_report_the_picked_value_and_keep_showing_the_given_one', async () => {
    const { onChange } = mount('a');

    await chooseOption(trigger(), 'Beta');

    expect(onChange.mock.calls).toEqual([['b']]);
    expect(trigger().textContent).toBe('Alpha');
  });

  it('should_follow_the_value_and_the_names_without_reporting_a_change', async () => {
    const { setValue, setOptions, onChange } = mount('a');

    setValue('b');
    await waitUntil(() => expect(trigger().textContent).toBe('Beta'));

    setOptions(DE);
    await waitUntil(() => expect(trigger().textContent).toBe('Berta'));

    expect(onChange).not.toHaveBeenCalled();
  });

  it('should_not_keep_a_selection_of_its_own_when_the_value_is_no_option', async () => {
    mount('missing');

    await chooseOption(trigger(), 'Beta');

    expect(trigger().textContent).toBe('');
  });

  it('should_give_its_other_attributes_to_the_root', async () => {
    const { onClick } = mount('a');

    trigger().click();

    expect(onClick).toHaveBeenCalled();
  });
});
