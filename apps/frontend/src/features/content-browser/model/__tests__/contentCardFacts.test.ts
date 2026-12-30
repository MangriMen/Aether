import { describe, expect, it } from 'vitest';

import {
  categoryToKey,
  humanizeCategory,
  summarizeGameVersions,
} from '../contentCardFacts';

describe('summarizeGameVersions', () => {
  it.each([
    [[], undefined],
    [['1.20.1'], '1.20.1'],
    [['1.9', '1.21.4', '1.10.2'], '1.9–1.21.4'],
    [['1.20', '23w31a', '1.21'], '1.20–1.21'],
    [['23w31a', '23w32a'], '23w32a'],
  ])('should_summarize_%j', (versions, expected) => {
    expect(summarizeGameVersions(versions)).toBe(expected);
  });
});

describe('category names', () => {
  it('should_make_a_dictionary_key_and_a_readable_fallback', () => {
    expect(categoryToKey('game-mechanics')).toBe('gameMechanics');
    expect(humanizeCategory('game-mechanics')).toBe('Game mechanics');
    expect(humanizeCategory('8x-')).toBe('8x-');
  });
});
