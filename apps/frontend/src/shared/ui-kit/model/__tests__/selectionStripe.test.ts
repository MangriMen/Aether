import { describe, expect, it } from 'vitest';

import { placeStripe, stripeTransition } from '../selectionStripe';

const LIST = { width: 200, height: 100 };
const TAB = { x: 40, y: 20, width: 60, height: 36 };

describe('placeStripe', () => {
  it('puts the stripe at the left of a vertical tab', () => {
    expect(placeStripe(TAB, LIST, true)).toEqual({
      left: 40,
      top: 30,
      right: 157,
      bottom: 54,
    });
  });

  it('puts the stripe under the text of a horizontal tab', () => {
    expect(placeStripe(TAB, LIST, false)).toEqual({
      left: 62,
      top: 51,
      right: 122,
      bottom: 46,
    });
  });
});

describe('stripeTransition', () => {
  it('moves the front edge first', () => {
    expect(stripeTransition('forward', true)).toMatch(/^bottom .*, top /);
    expect(stripeTransition('back', true)).toMatch(/^top .*, bottom /);
    expect(stripeTransition('forward', false)).toMatch(/^right .*, left /);
  });

  it('does not move without a change of tab', () => {
    expect(stripeTransition('none', false)).toBe('none');
  });
});
