import { describe, expect, it } from 'vitest';

import { cn } from '../cn';

describe('cn', () => {
  it.each([
    ['duration-200', 'duration-color'],
    ['duration-200', 'duration-small'],
    ['duration-200', 'duration-move'],
    ['duration-move', 'duration-200'],
    ['ease-out', 'ease-custom-expo'],
    ['ease-custom-expo', 'ease-out'],
  ])('should_keep_the_last_when_%s_meets_%s', (first, last) => {
    expect(cn(first, last)).toBe(last);
  });
});
