import { describe, expect, it } from 'vitest';

import { placeStripe, stripeKeyframes } from '../selectionStripe';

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

describe('stripeKeyframes', () => {
  const upper = { left: 0, top: 10, right: 197, bottom: 74 };
  const lower = { left: 0, top: 90, right: 197, bottom: -6 };

  it('reaches towards the new tab and arrives from the old one', () => {
    const [, leaving, arriving] = stripeKeyframes(upper, lower, true);

    expect(leaving).toMatchObject({ top: '10px', bottom: '64px' });
    expect(arriving).toMatchObject({ top: '80px', bottom: '-6px' });
    expect(arriving?.offset).toBe(leaving?.offset);
  });

  it('does the same the other way', () => {
    const [, leaving, arriving] = stripeKeyframes(lower, upper, true);

    expect(leaving).toMatchObject({ top: '80px', bottom: '-6px' });
    expect(arriving).toMatchObject({ top: '10px', bottom: '64px' });
  });
});
