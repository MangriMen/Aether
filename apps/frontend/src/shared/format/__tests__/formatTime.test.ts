import { describe, expect, it } from 'vitest';

import {
  formatRelativeTime,
  formatShortDateTime,
  formatTime,
  humanizeDuration,
} from '../formatTime';

// Built from local parts and passed on as the backend sends it, in UTC, so the expected text
// does not depend on the zone the test runs in.
const sent = new Date(2026, 0, 5, 15, 30).toISOString();

describe('formatTime', () => {
  it('should_show_a_moment_as_the_clock_of_this_computer_does', () => {
    expect(formatTime(sent, 'en')).toBe('January 5, 2026 3:30 PM');
  });

  it('should_show_a_moment_sent_in_another_zone_as_the_same_local_time', () => {
    // The same moment written as a clock 5:30 ahead of UTC shows it.
    const moment = new Date(2026, 0, 5, 15, 30).getTime();
    const ahead = new Date(moment + 330 * 60_000)
      .toISOString()
      .replace('Z', '+05:30');

    expect(formatTime(ahead, 'en')).toBe('January 5, 2026 3:30 PM');
  });
});

describe('the language argument', () => {
  it('should_give_each_call_its_own_language', () => {
    expect(formatTime(sent, 'ru')).toBe('5 января 2026 г., 15:30');
    expect(formatTime(sent, 'en')).toBe('January 5, 2026 3:30 PM');
    expect(formatShortDateTime(sent, 'ru')).toBe('05.01.2026 15:30');
    expect(formatShortDateTime(sent, 'en')).toBe('01/05/2026 3:30 PM');
    expect(formatRelativeTime(Date.now() - 86_400_000, 'ru')).toBe(
      'день назад',
    );
    expect(humanizeDuration(305, 'ru')).toBe('5 минут');
    expect(humanizeDuration(305, 'en')).toBe('5 minutes');
  });
});
