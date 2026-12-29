import { beforeEach, describe, expect, it } from 'vitest';

import { NO_FILTERS, type FilterTarget } from '../instanceFilter';
import {
  hasHiddenNewcomer,
  resetInstanceFilterSession,
} from '../instanceFilterStore';

const FABRIC = { ...NO_FILTERS, loader: 'fabric' } as const;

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

const look = (targets: FilterTarget[]) =>
  hasHiddenNewcomer(targets, FABRIC, '', Date.now());

describe('hasHiddenNewcomer', () => {
  beforeEach(() => {
    resetInstanceFilterSession();
    look([]);
  });

  it('sees a new instance that the filters would hide', () => {
    expect(look([vanilla])).toBe(true);
    expect(look([vanilla])).toBe(false);
  });

  it('does not take a damaged one for a new instance', () => {
    expect(look([damaged])).toBe(false);
  });
});
