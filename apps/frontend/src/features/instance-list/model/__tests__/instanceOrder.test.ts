import { describe, expect, it } from 'vitest';

import type { Instance } from '@/features/instance';

import { parseArrangement } from '../instanceArrangementStore';
import {
  arrangeInstances,
  DEFAULT_ARRANGEMENT,
  isGroupHeader,
  takePlayStamp,
  type Arrangement,
} from '../instanceOrder';

const instance = (id: string, fields: Partial<Instance> = {}): Instance =>
  ({
    id,
    name: id,
    loader: 'fabric',
    gameVersion: '1.21.4',
    created: '2026-01-01',
    lastPlayed: null,
    timePlayed: 0,
    ...fields,
  }) as Instance;

const INSTANCES = [
  instance('Pack 10', { gameVersion: '1.9', timePlayed: 5 }),
  instance('Pack 2', { lastPlayed: '2026-03-01' }),
  instance('b', { created: '2026-02-01', gameVersion: '1.21.4-pre1' }),
  instance('a', { gameVersion: '24w14a', timePlayed: 50 }),
];

const arrange = (arrangement: Partial<Arrangement>) =>
  arrangeInstances({
    instances: INSTANCES,
    broken: [],
    arrangement: { ...DEFAULT_ARRANGEMENT, ...arrangement },
    stampOf: takePlayStamp,
    locale: 'en',
  });

const ids = (arrangement: Partial<Arrangement>) =>
  arrange(arrangement).map((item) =>
    isGroupHeader(item) ? item.groupKey : item.instance.id,
  );

describe('arrangeInstances', () => {
  it('puts the latest played or created first', () => {
    expect(ids({ order: 'recent' })).toEqual(['Pack 2', 'b', 'a', 'Pack 10']);
  });

  it('compares the numbers in names as numbers', () => {
    expect(ids({ order: 'name' })).toEqual(['a', 'b', 'Pack 2', 'Pack 10']);
  });

  it('puts the longest played first, and the equal ones by name', () => {
    expect(ids({ order: 'played' })).toEqual(['a', 'Pack 10', 'b', 'Pack 2']);
  });

  it('puts releases above the rest, the newer first', () => {
    expect(ids({ order: 'version' })).toEqual(['Pack 2', 'b', 'Pack 10', 'a']);
  });

  it('keeps the order within the groups, which go by version', () => {
    expect(ids({ order: 'name', grouping: 'version' })).toEqual([
      'version:1.21.4',
      'Pack 2',
      'version:1.21.4-pre1',
      'b',
      'version:1.9',
      'Pack 10',
      'version:24w14a',
      'a',
    ]);
  });
});

describe('parseArrangement', () => {
  it('drops what it does not know', () => {
    expect(parseArrangement('not json')).toEqual(DEFAULT_ARRANGEMENT);
    expect(parseArrangement('{"order":"size","grouping":"loader"}')).toEqual({
      order: 'recent',
      grouping: 'loader',
      view: 'grid',
    });
    expect(parseArrangement('{"view":"table"}').view).toBe('grid');
    expect(parseArrangement('{"view":"rows"}').view).toBe('rows');
  });
});
