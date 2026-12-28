import type { JSX } from '@solidjs/web';

import { render } from '@solidjs/web';
import { createMemo, flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CombinedTooltip } from '../CombinedTooltip';

let dispose: (() => void) | undefined;

const mount = (ui: () => JSX.Element) => {
  dispose = render(ui, document.body);
  flush();
};

const trigger = () => document.querySelector<HTMLButtonElement>('button')!;

const hover = () => {
  trigger().dispatchEvent(
    new PointerEvent('pointerenter', { bubbles: false, pointerType: 'mouse' }),
  );
  trigger().dispatchEvent(
    new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }),
  );
  vi.advanceTimersByTime(1000);
  flush();
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('CombinedTooltip', () => {
  it('renders the trigger with its attributes', () => {
    mount(() => (
      <CombinedTooltip aria-label='tip' label='Label'>
        trigger
      </CombinedTooltip>
    ));

    expect(trigger()).not.toBeNull();
    expect(trigger().getAttribute('aria-label')).toBe('tip');
    expect(trigger().textContent).toBe('trigger');
  });

  it('should_name_the_trigger_after_a_string_label_when_no_aria_label_is_given', () => {
    mount(() => (
      <CombinedTooltip label='Close'>
        <svg />
      </CombinedTooltip>
    ));

    expect(trigger().getAttribute('aria-label')).toBe('Close');
  });

  it('should_keep_the_visible_text_as_the_name_when_the_trigger_has_text', () => {
    mount(() => (
      <CombinedTooltip label='Game version'>
        <svg />
        fabric 1.20.1
      </CombinedTooltip>
    ));

    expect(trigger().hasAttribute('aria-label')).toBe(false);
  });

  it('should_keep_the_text_of_a_nested_element_as_the_name', () => {
    // Inserted by the element's own effect, after the element exists.
    const Name = () => {
      const name = createMemo(() => 'Steve');

      return <span>{name()}</span>;
    };

    mount(() => (
      <CombinedTooltip label='Activate'>
        <div>
          <Name />
        </div>
      </CombinedTooltip>
    ));

    expect(trigger().hasAttribute('aria-label')).toBe(false);
  });

  it('should_not_name_the_trigger_when_the_label_is_not_a_string', () => {
    // No text in the trigger, so only the type of the label keeps it unnamed
    mount(() => (
      <CombinedTooltip label={<b>Close</b>}>
        <svg />
      </CombinedTooltip>
    ));

    expect(trigger().hasAttribute('aria-label')).toBe(false);
  });

  it('shows the label after hovering the trigger', () => {
    mount(() => (
      <CombinedTooltip label='Tooltip text'>trigger</CombinedTooltip>
    ));

    hover();

    expect(document.body.textContent).toContain('Tooltip text');
  });

  it('renders a JSX label', () => {
    mount(() => (
      <CombinedTooltip label={<strong>Rich</strong>}>trigger</CombinedTooltip>
    ));

    hover();

    expect(document.querySelector('strong')!.textContent).toBe('Rich');
  });

  it('does not show the label when disableTooltip is set', () => {
    mount(() => (
      <CombinedTooltip disableTooltip label='Tooltip text'>
        trigger
      </CombinedTooltip>
    ));

    hover();

    expect(document.body.textContent).not.toContain('Tooltip text');
  });

  it('does not show the label for a controlled open tooltip when disableTooltip is set', () => {
    mount(() => (
      <CombinedTooltip open disableTooltip label='Tooltip text'>
        trigger
      </CombinedTooltip>
    ));

    expect(document.body.textContent).not.toContain('Tooltip text');
  });

  it('renders a custom trigger component', () => {
    mount(() => (
      <CombinedTooltip as='a' href='/x' label='Label'>
        link
      </CombinedTooltip>
    ));

    const link = document.querySelector('a');

    expect(link).not.toBeNull();
    expect(link!.getAttribute('href')).toBe('/x');
  });
});
