import { describe, expect, it } from 'vitest';

import { formatPlayedHours } from '../formatPlayedHours';

describe('formatPlayedHours', () => {
  it('says nothing when there was no play', () => {
    expect(formatPlayedHours(0, 'en')).toBe('');
  });

  it('counts minutes below an hour, at least one', () => {
    expect(formatPlayedHours(5, 'en')).toBe('1 min');
    expect(formatPlayedHours(35 * 60 + 59, 'en')).toBe('35 min');
  });

  it('counts whole hours from one up, however many', () => {
    expect(formatPlayedHours(3600, 'en')).toBe('1 hr');
    expect(formatPlayedHours(400 * 3600 + 3599, 'en')).toBe('400 hr');
  });

  it('writes the units of the language', () => {
    expect(formatPlayedHours(2 * 3600, 'ru')).toBe('2 ч');
  });
});
