import { describe, expect, it } from 'vitest';

import { loadedData } from '../loadedData';

/** A query whose data may not be read: reading it while not loaded fails the test. */
const query = (state: {
  isSuccess: boolean;
  isRefetchError: boolean;
  data: number | undefined;
}) => ({
  isSuccess: state.isSuccess,
  isRefetchError: state.isRefetchError,
  get data() {
    if (!state.isSuccess && !state.isRefetchError) {
      throw new Error('The data of a query that has not loaded was read');
    }

    return state.data;
  },
});

describe('loadedData', () => {
  // Loading, disabled or failed on the first load: none of them is a success or a refetch error.
  it('should_give_nothing_before_the_query_has_loaded', () => {
    expect(
      loadedData(
        query({ isSuccess: false, isRefetchError: false, data: undefined }),
      ),
    ).toBeUndefined();
  });

  it('should_keep_the_data_through_a_failed_refetch', () => {
    expect(
      loadedData(query({ isSuccess: false, isRefetchError: true, data: 1 })),
    ).toBe(1);
  });

  it('should_give_the_data_of_a_loaded_query', () => {
    expect(
      loadedData(query({ isSuccess: true, isRefetchError: false, data: 2 })),
    ).toBe(2);
  });
});
