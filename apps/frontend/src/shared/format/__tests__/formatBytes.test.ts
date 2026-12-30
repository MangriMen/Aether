import { describe, expect, it } from 'vitest';

import { formatBytes } from '../formatBytes';

describe('formatBytes', () => {
  it('drops fraction digits for bytes by default', () => {
    expect(formatBytes(512, 'en')).toBe('512 bytes');
  });

  it('goes to the next unit instead of rounding up to 1,024', () => {
    expect(formatBytes(1024 * 1024 - 1, 'en')).toBe('1 MB');
    expect(formatBytes(1023 * 1024, 'en')).toBe('1,023 kB');
  });

  it.each([
    [0, '0 bytes'],
    [1, '1 byte'],
    [-5, '0 bytes'],
    [1023, '1,023 bytes'],
    [1024, '1 kB'],
    [1536, '1.5 kB'],
    [100.5 * 1024, '101 kB'],
    [5 * 1024 ** 3, '5 GB'],
    [2048 * 1024 ** 4, '2,048 TB'],
  ])('shows %d bytes as %s', (bytes, shown) => {
    expect(formatBytes(bytes, 'en')).toBe(shown);
  });

  it('writes the number and the unit in the language asked', () => {
    // A no-break space stands between the number and the unit.
    expect(formatBytes(1536, 'ru').replace(/\s/g, ' ')).toBe('1,5 кБ');
  });

  it('uses a fixed number of fraction digits when asked', () => {
    expect(formatBytes(1536, 'en', { fractionDigits: 2 })).toBe('1.50 kB');
    expect(formatBytes(512, 'en', { fractionDigits: 1 })).toBe('512.0 bytes');
  });
});
