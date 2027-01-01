import { describe, expect, it } from 'vitest';

import type { Instance } from '@/features/instance';

import { pickHeroInstance } from '../heroInstance';
import { takePlayStamp } from '../instanceOrder';

const instance = (id: string, created: string, rest: Partial<Instance> = {}) =>
  ({
    id,
    created,
    lastPlayed: null,
    timePlayed: 0,
    installStage: 'installed',
    ...rest,
  }) as Instance;

const pick = (...instances: Instance[]) =>
  pickHeroInstance(instances, takePlayStamp)?.id;

describe('pickHeroInstance', () => {
  it('takes the one played last', () => {
    expect(
      pick(
        instance('a', '2026-01-01', { lastPlayed: '2026-05-01' }),
        instance('b', '2026-04-01'),
      ),
    ).toBe('a');
  });

  it('takes a new one that was made after the last play', () => {
    expect(
      pick(
        instance('a', '2026-01-01', { lastPlayed: '2026-03-01' }),
        instance('b', '2026-04-01'),
      ),
    ).toBe('b');
  });

  it('takes one that is not installed only when there is no other', () => {
    const missing = instance('a', '2026-06-01', {
      installStage: 'not_installed',
    });

    expect(pick(missing, instance('b', '2026-01-01'))).toBe('b');
    expect(pick(missing)).toBe('a');
  });

  it('should take the pinned one when it is not installed', () => {
    const pinned = instance('a', '2026-01-01', {
      installStage: 'not_installed',
    });
    const list = [pinned, instance('b', '2026-04-01')];

    expect(pickHeroInstance(list, takePlayStamp, 'a')?.id).toBe('a');
    // A pin of one that is not in the list changes nothing.
    expect(pickHeroInstance(list, takePlayStamp, 'gone')?.id).toBe('b');
  });

  it('takes nothing from an empty list', () => {
    expect(pick()).toBeUndefined();
  });
});
