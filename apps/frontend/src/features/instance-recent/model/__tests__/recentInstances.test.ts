import { describe, expect, it } from 'vitest';

import {
  getRecentInstanceState,
  selectRecentInstances,
  type RecentSelection,
} from '../recentInstances';

const instance = (id: string, lastPlayed: string | null, created = '01') => ({
  id,
  created: `2026-01-${created}T00:00:00Z`,
  lastPlayed: lastPlayed && `2026-02-${lastPlayed}T00:00:00Z`,
});

const INSTANCES = [
  instance('old', '01'),
  instance('new', '03'),
  instance('middle', '02'),
];

const select = (
  instances = INSTANCES,
  selection: Partial<RecentSelection> = {},
) =>
  selectRecentInstances(instances, {
    limit: 2,
    previousIds: [],
    requiredIds: [],
    ...selection,
  }).map(({ id }) => id);

describe('selectRecentInstances', () => {
  it('should_take_the_latest_played_and_count_a_new_one_by_its_creation', () => {
    expect(select()).toEqual(['new', 'middle']);

    const added = instance('added', null, '31');
    const later = instance('unplayed', null, '01');

    expect(select([...INSTANCES, added, later], { limit: 5 })).toEqual([
      'new',
      'middle',
      'old',
      'added',
      'unplayed',
    ]);
  });

  it('should_not_move_the_shown_ones_and_place_a_newcomer_by_recency', () => {
    const played = [
      instance('old', '01'),
      instance('new', '03'),
      instance('middle', '09'),
    ];

    expect(select(played, { previousIds: ['new', 'middle'] })).toEqual([
      'new',
      'middle',
    ]);
    expect(
      select([...played, instance('latest', '10')], {
        previousIds: ['new', 'middle'],
      }),
    ).toEqual(['latest', 'middle']);
  });

  it('should_keep_the_required_ones_in_place_of_the_least_recent', () => {
    expect(select(INSTANCES, { requiredIds: ['old'] })).toEqual(['new', 'old']);
    expect(select(INSTANCES, { requiredIds: ['old', 'middle'] })).toEqual([
      'middle',
      'old',
    ]);
    expect(select(INSTANCES, { requiredIds: ['gone', null] })).toEqual([
      'new',
      'middle',
    ]);
  });

  it('should_show_nothing_when_nothing_fits', () => {
    expect(select(INSTANCES, { limit: 0, requiredIds: ['old'] })).toEqual([]);
  });
});

describe('getRecentInstanceState', () => {
  it('should_name_an_install_over_the_launch_that_started_it', () => {
    const launching = { isRunning: false, isLaunching: true };

    expect(getRecentInstanceState('installing', launching)).toBe('installing');
    expect(getRecentInstanceState('installed', launching)).toBe('launching');
    expect(getRecentInstanceState('installed', { isRunning: true })).toBe(
      'running',
    );
    expect(getRecentInstanceState('not_installed', undefined)).toBe(
      'notInstalled',
    );
    expect(getRecentInstanceState('installed', undefined)).toBeUndefined();
  });
});
