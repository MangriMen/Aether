import { describe, expect, it } from 'vitest';

import { formatTimePlayedHumanized } from '../formatTimePlayed';

describe('formatTimePlayedHumanized', () => {
  it('formats in the language it is given', () => {
    expect(formatTimePlayedHumanized(305, 'en')).toBe('5 minutes');
    expect(formatTimePlayedHumanized(305, 'ru')).toBe('5 минут');
  });
});
