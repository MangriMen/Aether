import { describe, expect, it } from 'vitest';

import { fitNameSize, fitNameWidth, getMaxNameSize } from '../fitName';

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

  it('keeps under the height, with room for accents and tails', () => {
    expect(fitNameSize({ ...room, height: 50, wordWidths: [100] }).size).toBe(
      40,
    );
  });

  it('says that a name which does not fit at the smallest size is cut', () => {
    expect(fitNameSize({ ...room, wordWidths: [2000] })).toEqual({
      size: 18,
      isClipped: true,
    });
  });
});

describe('getMaxNameSize', () => {
  it('grows with the block and stops at the largest size', () => {
    expect(getMaxNameSize(88, 0.235, 216)).toBe(51);
    expect(getMaxNameSize(88, 0.235, 486)).toBe(88);
  });
});

describe('fitNameWidth', () => {
  const fit = (word: number) =>
    fitNameWidth({ ...room, wordWidths: [word] }, [200, 300], 24);

  it('keeps the narrow width while the name stays comfortably large', () => {
    expect(fit(400)).toEqual({ size: 50, isClipped: false, widthIndex: 0 });
  });

  it('takes a wider one for a name that would get small', () => {
    expect(fit(1000)).toEqual({ size: 30, isClipped: false, widthIndex: 1 });
  });

  it('takes the widest for a name that is cut in every one', () => {
    expect(fit(3000)).toEqual({ size: 18, isClipped: true, widthIndex: 1 });
  });
});
