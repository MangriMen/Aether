import { describe, expect, it } from 'vitest';

import { categoryToKey, humanizeCategory } from '../contentCardFacts';

describe('category names', () => {
  it('should_make_a_dictionary_key_and_a_readable_fallback', () => {
    expect(categoryToKey('game-mechanics')).toBe('gameMechanics');
    expect(humanizeCategory('game-mechanics')).toBe('Game mechanics');
    expect(humanizeCategory('8x-')).toBe('8x-');
  });
});
