import { beforeEach, describe, expect, it } from 'vitest';

import type { FilterTarget } from '../instanceFilter';

import {
  resetInstanceFilterSession,
  takeNewcomers,
} from '../instanceFilterStore';

const vanilla: FilterTarget = {
  id: 'vanilla',
  text: 'vanilla',
  loader: 'vanilla',
  state: 'ready',
};
const damaged: FilterTarget = {
  id: 'damaged',
  text: 'damaged',
  state: 'broken',
};

describe('takeNewcomers', () => {
  beforeEach(() => {
    resetInstanceFilterSession();
    takeNewcomers([]);
  });

  it('sees a new instance once', () => {
    expect(takeNewcomers([vanilla])).toEqual([vanilla]);
    expect(takeNewcomers([vanilla])).toEqual([]);
  });

  it('does not take a damaged one for a new instance', () => {
    expect(takeNewcomers([damaged])).toEqual([]);
  });
});
