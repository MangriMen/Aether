import { describe, expect, it } from 'vitest';

import { getSeedFromId } from '../seed';

describe('getSeedFromId', () => {
  it('should_keep_the_same_seed_when_the_id_is_the_same_as_before', () => {
    // Pinned: a change here changes the island of every instance.
    expect(getSeedFromId('a1b2c3d4-0000-4000-8000-000000000000')).toBe(
      4030009908,
    );
    expect(getSeedFromId('Каменный век')).toBe(2034827884);
  });
});
