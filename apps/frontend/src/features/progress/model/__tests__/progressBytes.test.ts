import { describe, expect, it } from 'vitest';

import { formatProgressBytes } from '../progressBytes';

const fmt = {
  formatSize: (n: number) => `${n}B`,
  formatSpeed: (n: number) => `${n}B/s`,
};

describe('formatProgressBytes', () => {
  it.each([
    ['all is known', 1, 2, 3, '1B / 2B · 3B/s'],
    ['the speed is unknown', 1, 2, null, '1B / 2B'],
    ['the done bytes are unknown', null, 2, 3, ''],
    ['the size is unknown', 1, null, 3, ''],
  ])('formats when %s', (_, bytesDone, bytesTotal, speed, expected) => {
    expect(formatProgressBytes({ bytesDone, bytesTotal, speed }, fmt)).toBe(
      expected,
    );
  });
});
