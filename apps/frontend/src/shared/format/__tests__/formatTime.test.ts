import { describe, expect, it } from 'vitest';

import { dayjs } from '../dayjs';
import { formatTime } from '../formatTime';

describe('formatTime', () => {
  it('should_show_a_moment_as_the_clock_of_this_computer_does', () => {
    // Built from local parts and passed on as the backend sends it, in UTC, so the expected
    // text does not depend on the zone the test runs in.
    const sent = new Date(2026, 0, 5, 15, 30).toISOString();

    expect(formatTime(dayjs(sent))).toBe('January 5, 2026 3:30 PM');
  });
});
