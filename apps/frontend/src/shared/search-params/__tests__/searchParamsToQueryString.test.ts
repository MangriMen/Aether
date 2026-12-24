import { describe, expect, it } from 'vitest';

import { searchParamsToQueryString } from '../searchParamsToQueryString';

describe('searchParamsToQueryString', () => {
  it('should_repeat_the_key_for_each_value_of_an_array', () => {
    expect(searchParamsToQueryString({ loaders: ['fabric', 'quilt'] })).toBe(
      'loaders=fabric&loaders=quilt',
    );
  });

  it('should_leave_out_what_is_not_set', () => {
    expect(
      searchParamsToQueryString({ query: undefined, loaders: [], page: '1' }),
    ).toBe('page=1');
  });

  it('should_escape_what_would_break_the_address', () => {
    expect(searchParamsToQueryString({ query: 'a&b=c d' })).toBe(
      'query=a%26b%3Dc+d',
    );
  });
});
