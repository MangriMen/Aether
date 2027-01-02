import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useAltScroll } from '../useAltScroll';

let dispose: (() => void) | undefined;

/** An area 100px high and wide over 1000px of content; jsdom lays nothing out itself. */
const area = (parent: Element = document.body, style = 'auto') => {
  const element = parent.appendChild(document.createElement('div'));
  element.style.overflowX = style;
  element.style.overflowY = style;

  for (const [key, value] of [
    ['clientHeight', 100],
    ['clientWidth', 100],
    ['scrollHeight', 1000],
    ['scrollWidth', 1000],
  ] as const) {
    Object.defineProperty(element, key, { value });
  }

  return element;
};

const wheel = (target: Element, init: WheelEventInit) => {
  const event = new WheelEvent('wheel', {
    bubbles: true,
    cancelable: true,
    altKey: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
};

describe('useAltScroll', () => {
  beforeEach(() => {
    dispose = render(() => {
      useAltScroll();
      return null;
    }, document.createElement('div'));
    flush();
  });

  afterEach(() => {
    dispose?.();
    document.body.replaceChildren();
  });

  it.each([
    ['without_alt', { altKey: false }],
    ['with_ctrl', { ctrlKey: true }],
  ])('should_leave_the_wheel_alone_when_%s', (_, init) => {
    const list = area();

    const event = wheel(list, { deltaY: 100, ...init });

    expect(list.scrollTop).toBe(0);
    expect(event.defaultPrevented).toBe(false);
  });

  it('should_leave_the_wheel_alone_when_already_prevented', () => {
    const list = area();
    list.addEventListener('wheel', (event) => event.preventDefault());

    wheel(list, { deltaY: 100 });

    expect(list.scrollTop).toBe(0);
  });

  // The lock of a menu or a dialog comes up long after the app and listens on the document.
  it('should_leave_the_wheel_alone_when_a_later_document_listener_prevents_it', () => {
    const lock = (event: Event) => event.preventDefault();
    document.addEventListener('wheel', lock, { passive: false });
    const list = area();

    wheel(list, { deltaY: 100 });
    document.removeEventListener('wheel', lock);

    expect(list.scrollTop).toBe(0);
  });

  it.each([
    ['pixels', WheelEvent.DOM_DELTA_PIXEL, 100, 500],
    ['lines', WheelEvent.DOM_DELTA_LINE, 1, 200],
    ['pages', WheelEvent.DOM_DELTA_PAGE, 1, 500],
  ])(
    'should_scroll_five_times_as_far_when_wheel_counts_in_%s',
    (_, deltaMode, deltaY, expected) => {
      const list = area();

      const event = wheel(list, { deltaY, deltaMode });

      expect(list.scrollTop).toBe(expected);
      expect(event.defaultPrevented).toBe(true);
    },
  );

  it.each([
    ['as_vertical', { deltaY: 100 }],
    ['swapped_by_the_engine', { deltaX: 100 }],
  ])('should_scroll_sideways_when_shift_wheel_comes_%s', (_, delta) => {
    const list = area();

    wheel(list, { shiftKey: true, ...delta });

    expect([list.scrollLeft, list.scrollTop]).toEqual([500, 0]);
  });

  it('should_scroll_the_inner_area_when_it_has_room', () => {
    const outer = area();
    const inner = area(outer);

    wheel(inner.appendChild(document.createElement('span')), { deltaY: 100 });

    expect([inner.scrollTop, outer.scrollTop]).toEqual([500, 0]);
  });

  it('should_pass_to_the_outer_area_when_inner_is_at_the_edge', () => {
    const outer = area();
    outer.scrollTop = 600;

    wheel(area(outer), { deltaY: -100 });

    expect(outer.scrollTop).toBe(100);
  });

  it('should_stay_when_inner_at_the_edge_contains_overscroll', () => {
    const outer = area();
    outer.scrollTop = 600;
    const inner = area(outer);
    inner.style.setProperty('overscroll-behavior-y', 'contain');

    const event = wheel(inner, { deltaY: -100 });

    expect(outer.scrollTop).toBe(600);
    expect(event.defaultPrevented).toBe(false);
  });

  it('should_skip_an_area_that_does_not_scroll', () => {
    const outer = area();
    const hidden = area(outer, 'hidden');

    wheel(hidden, { deltaY: 100 });

    expect([hidden.scrollTop, outer.scrollTop]).toEqual([0, 500]);
  });
});
