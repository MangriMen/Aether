import { describe, expect, it } from 'vitest';

import {
  countByGroup,
  listVersions,
  matchesFilters,
  NO_FILTERS,
  type FilterTarget,
  type InstanceFilters,
  type PlayedFilter,
} from '../instanceFilter';
import { parseFilters } from '../instanceFilterStore';

const NOW = Date.parse('2026-12-30T00:00:00Z');

const daysAgo = (days: number) =>
  new Date(NOW - days * 24 * 60 * 60 * 1000).toISOString();

const target = (
  id: string,
  rest: Partial<FilterTarget> = {},
): FilterTarget => ({
  id,
  text: id,
  loader: 'fabric',
  version: '1.21.4',
  state: 'ready',
  lastPlayed: null,
  ...rest,
});

const TARGETS = [
  target('a'),
  target('b', { loader: 'forge' }),
  target('c', { version: '1.20.1', state: 'running' }),
  { id: 'd', text: 'd', state: 'broken' } satisfies FilterTarget,
];

const passing = (filters: Partial<InstanceFilters>, query = '') =>
  TARGETS.filter((item) =>
    matchesFilters(item, { ...NO_FILTERS, ...filters }, query, NOW),
  ).map(({ id }) => id);

describe('matchesFilters', () => {
  it('should_need_every_group_and_any_value_of_one', () => {
    expect(passing({})).toEqual(['a', 'b', 'c', 'd']);
    expect(passing({ versions: ['1.21.4', '1.20.1'] })).toEqual([
      'a',
      'b',
      'c',
    ]);
    expect(passing({ loader: 'fabric', states: ['running'] })).toEqual(['c']);
    expect(passing({ states: ['broken'] })).toEqual(['d']);
  });

  it('should_not_tell_the_letters_of_one_sound_apart', () => {
    const tree = target('e', { text: 'Ёлка' });

    expect(matchesFilters(tree, NO_FILTERS, ' елка ', NOW)).toBe(true);
  });

  it.each<[PlayedFilter, number | null, boolean]>([
    ['week', 7, true],
    ['week', 8, false],
    ['month', 30, true],
    ['month', 31, false],
    ['old', 182, false],
    ['old', 183, true],
    ['old', null, false],
    ['never', null, true],
    ['never', 1, false],
  ])('should_take_%s_for_%s_days_as_%s', (played, days, expected) => {
    const item = target('e', {
      lastPlayed: days === null ? null : daysAgo(days),
    });

    expect(matchesFilters(item, { ...NO_FILTERS, played }, '', NOW)).toBe(
      expected,
    );
  });

  it('should_not_call_a_damaged_instance_never_played', () => {
    expect(passing({ played: 'never' })).toEqual(['a', 'b', 'c']);
  });
});

describe('countByGroup', () => {
  it('should_count_with_the_other_groups_but_not_its_own', () => {
    const filters = {
      ...NO_FILTERS,
      loader: 'fabric' as const,
      versions: ['1.20.1'],
    };

    expect(countByGroup(TARGETS, filters, '', NOW, 'loader')).toEqual({
      any: 1,
      byValue: { fabric: 1 },
    });
    expect(countByGroup(TARGETS, filters, '', NOW, 'versions')).toEqual({
      any: 2,
      byValue: { '1.21.4': 1, '1.20.1': 1 },
    });
  });
});

describe('listVersions', () => {
  it('should_put_the_newer_releases_first_and_the_rest_below', () => {
    const versions = [
      '1.9',
      'b1.7.3',
      '1.21.4-pre1',
      '24w14a',
      '1.21.4',
      '26.1',
      '1.21.4-rc1',
    ];

    expect(
      listVersions(
        versions.map((version) => target(version, { version })),
        ['1.21'],
      ),
    ).toEqual([
      '26.1',
      '1.21.4',
      '1.21.4-rc1',
      '1.21.4-pre1',
      '1.21',
      '1.9',
      'b1.7.3',
      '24w14a',
    ]);
  });
});

describe('parseFilters', () => {
  it('should_drop_what_it_does_not_know', () => {
    expect(
      parseFilters(
        '{"loader":"rift","versions":["1.0",2],"states":["ready","gone"],"played":"year"}',
      ),
    ).toEqual({ ...NO_FILTERS, versions: ['1.0'], states: ['ready'] });
    expect(parseFilters('null')).toEqual(NO_FILTERS);
  });
});
