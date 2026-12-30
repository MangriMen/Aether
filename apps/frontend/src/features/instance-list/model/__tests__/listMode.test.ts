import { describe, expect, it } from 'vitest';

import { getListMode } from '../listMode';

const mode = (count: number, isComplete = true) =>
  getListMode({ hasAnswered: true, isComplete, count });

describe('getListMode', () => {
  it('knows nothing until both lists have answered', () => {
    expect(
      getListMode({ hasAnswered: false, isComplete: false, count: 5 }),
    ).toBe('unknown');
  });

  it('tells no instances, a few and many apart', () => {
    expect([0, 1, 3, 4].map((count) => mode(count))).toEqual([
      'empty',
      'few',
      'few',
      'many',
    ]);
  });

  it('does not call the page empty when a list has failed', () => {
    expect(mode(0, false)).toBe('unknown');
    expect(mode(1, false)).toBe('few');
  });
});
