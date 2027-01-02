import { describe, expect, it } from 'vitest';

import type { BrokenInstance, Instance } from '@/features/instance';

import {
  getShownKeys,
  arrangeInstances,
  takePlayStamp,
} from '../instanceOrder';
import {
  addInstances,
  getInstancesOf,
  getRange,
  getSelectionKey,
  keepKnown,
  toggleKey,
  type SelectionPlace,
} from '../selection';

const instance = (id: string, created = '2026-01-01') =>
  ({ id, name: id, created, lastPlayed: null, timePlayed: 0 }) as Instance;

const broken = (id: string) =>
  ({ id, reason: 'x' }) as unknown as BrokenInstance;

const place = (instanceOf: Instance | BrokenInstance, at = instanceOf.id) => ({
  place: at,
  instance: instanceOf,
});

const ids = (instances: readonly { id: string }[]) =>
  instances.map(({ id }) => id);

const [alpha, beta, gamma] = [
  instance('alpha'),
  instance('beta'),
  instance('gamma'),
];

describe('selection', () => {
  it('should_mark_and_unmark_when_toggled', () => {
    const marked = toggleKey(new Set(), 'a');

    expect([...marked]).toEqual(['a']);
    expect([...toggleKey(marked, 'a')]).toEqual([]);
  });

  it.each([
    { name: 'forward', from: 'alpha', to: gamma },
    { name: 'backward', from: 'gamma', to: alpha },
  ])(
    'should_take_the_places_between_when_the_range_goes_$name',
    ({ from, to }) => {
      const places = [alpha, beta, gamma].map((item) => place(item));

      expect(ids(getRange(places, from, place(to)))).toEqual([
        'alpha',
        'beta',
        'gamma',
      ]);
    },
  );

  it('should_take_only_the_end_when_the_start_is_not_on_the_screen', () => {
    const places = [alpha, beta].map((item) => place(item));

    expect(ids(getRange(places, 'gone', place(beta)))).toEqual(['beta']);
  });

  it('should_leave_out_damaged_ones_when_they_are_inside_the_range', () => {
    const damaged = broken('broken');
    const places = [place(alpha), place(damaged), place(beta)];

    expect(ids(getRange(places, 'alpha', place(beta)))).toEqual([
      'alpha',
      'beta',
    ]);
    expect(ids(getRange(places, 'alpha', place(damaged)))).toEqual([
      'alpha',
      'broken',
    ]);
  });

  it('should_count_an_instance_once_when_it_has_two_places', () => {
    const places: SelectionPlace[] = [
      place(alpha, 'alpha@one'),
      place(alpha, 'alpha@two'),
    ];

    expect(ids(getInstancesOf(places))).toEqual(['alpha']);
    expect(addInstances(new Set(), [alpha, alpha]).size).toBe(1);
  });

  it('should_not_be_marked_when_it_is_new_with_the_id_of_a_removed_one', () => {
    const marked = addInstances(new Set(), [alpha]);
    const again = instance('alpha', '2026-02-02');

    expect(marked.has(getSelectionKey(again))).toBe(false);
    expect([...keepKnown(marked, new Set([getSelectionKey(again)]))]).toEqual(
      [],
    );
  });

  it('should_keep_the_same_set_when_all_of_it_is_there', () => {
    const marked = addInstances(new Set(), [alpha]);

    expect(keepKnown(marked, new Set([getSelectionKey(alpha)]))).toBe(marked);
  });

  it('should_leave_out_of_sight_what_search_and_collapsed_group_hide', () => {
    const items = arrangeInstances({
      instances: [alpha, beta, gamma],
      broken: [],
      arrangement: { order: 'name', grouping: 'custom' },
      groups: [{ id: 'g', name: 'g', instanceIds: ['beta'] }] as never,
      stampOf: takePlayStamp,
      locale: 'en',
    });

    // The search leaves beta and gamma, and the group of beta is collapsed.
    const shown = getShownKeys(
      items,
      new Set(['beta', 'gamma']),
      new Set(['custom:g']),
    );

    expect([...shown]).toEqual(['card:gamma']);
  });
});
