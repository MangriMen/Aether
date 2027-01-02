import type { JSX } from '@solidjs/web';

import { render } from '@solidjs/web';
import { createSignal, flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Button } from '../Button';

let dispose: (() => void) | undefined;

const mount = (ui: () => JSX.Element) => {
  dispose = render(ui, document.body);
};

const button = () => document.querySelector<HTMLButtonElement>('button')!;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('Button', () => {
  it('should_keep_the_focus_when_it_starts_loading', () => {
    const [isLoading, setLoading] = createSignal(false);

    mount(() => <Button loading={isLoading()}>Save</Button>);
    button().focus();
    setLoading(true);
    flush();

    expect(button().disabled).toBe(false);
    expect(button().getAttribute('aria-disabled')).toBe('true');
    expect(button().getAttribute('aria-busy')).toBe('true');
    expect(document.activeElement).toBe(button());
  });

  it('should_take_presses_again_when_it_stops_loading', () => {
    const [isLoading, setLoading] = createSignal(true);
    const onClick = vi.fn();

    mount(() => (
      <Button loading={isLoading()} onClick={onClick}>
        Save
      </Button>
    ));
    button().click();

    expect(onClick).not.toHaveBeenCalled();

    setLoading(false);
    flush();
    button().click();

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('should_not_submit_its_form_when_it_is_pressed_while_loading', () => {
    const onSubmit = vi.fn((event: Event) => event.preventDefault());

    mount(() => (
      <form onSubmit={onSubmit}>
        <Button type='submit' loading>
          Save
        </Button>
      </form>
    ));
    button().click();

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('should_keep_the_aria_disabled_of_the_caller_when_it_is_not_loading', () => {
    mount(() => <Button aria-disabled='true'>Save</Button>);

    expect(button().getAttribute('aria-disabled')).toBe('true');
  });
});
