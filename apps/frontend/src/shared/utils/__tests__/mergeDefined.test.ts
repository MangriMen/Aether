import { describe, expect, it } from 'vitest';

import { mergeDefined } from '../mergeDefined';

interface Filters {
  query?: string;
  page?: number;
}

describe('mergeDefined', () => {
  it('should_let_a_later_source_win', () => {
    expect(mergeDefined<Filters>({ query: 'a', page: 1 }, { page: 0 })).toEqual(
      {
        query: 'a',
        page: 0,
      },
    );
  });

  it('should_keep_a_value_that_a_later_source_leaves_undefined', () => {
    expect(
      mergeDefined<Filters>({ query: 'a' }, undefined, { query: undefined }),
    ).toStrictEqual({ query: 'a' });
  });
});
