import { describe, expect, it } from 'vitest';

import { fitNameSize } from '../fitName';

// Words as wide as their size is high, and twice that.
const room = {
  spaceWidth: 25,
  width: 200,
  height: 200,
  min: 18,
  max: 88,
  lineHeight: 1,
};

describe('fitNameSize', () => {
  it('takes the largest size a single word fits the width at', () => {
    expect(fitNameSize({ ...room, wordWidths: [400] })).toEqual({
      size: 50,
      isClipped: false,
    });
  });

  it('breaks into two lines to stay large', () => {
    expect(fitNameSize({ ...room, wordWidths: [200, 200] }).size).toBe(88);
  });

  it('keeps under the height, with room for the tails of the letters', () => {
    expect(fitNameSize({ ...room, height: 42, wordWidths: [100] }).size).toBe(
      38,
    );
  });

  it('says that a name which does not fit at the smallest size is cut', () => {
    expect(fitNameSize({ ...room, wordWidths: [2000] })).toEqual({
      size: 18,
      isClipped: true,
    });
  });
});
