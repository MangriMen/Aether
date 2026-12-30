import { describe, expect, it } from 'vitest';

import { summarizeGameVersions } from '../gameVersions';

describe('summarizeGameVersions', () => {
  it.each([
    [[], undefined],
    [['1.20.1'], '1.20.1'],
    [['1.9', '1.21.4', '1.10.2'], '1.9–1.21.4'],
    [['1.20', '23w31a', '1.21'], '1.20–1.21'],
    [['23w31a', '23w32a'], '23w32a'],
  ])('should_summarize_%j', (versions, expected) => {
    expect(summarizeGameVersions(versions)).toBe(expected);
  });
});
