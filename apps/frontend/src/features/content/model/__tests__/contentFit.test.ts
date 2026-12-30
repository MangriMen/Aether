import { describe, expect, it } from 'vitest';

import type { ContentVersion } from '../contentItem';

import { findMisfit, pickDefaultVersion } from '../contentFit';

const instance = { gameVersion: '1.21.4', loader: 'fabric' } as const;

const version = (id: string, gameVersions: string[], loaders: string[]) =>
  ({ id, gameVersions, loaders, files: [] }) as unknown as ContentVersion;

// Newest first.
const versions = [
  version('newest', ['1.21.5'], ['forge']),
  version('for-game', ['1.21.4'], ['forge']),
  version('filtered', ['1.20.1'], ['fabric']),
];

describe('pickDefaultVersion', () => {
  it.each([
    [
      'passing_the_filters',
      { gameVersions: ['1.20.1'], loaders: ['fabric'] },
      'filtered',
    ],
    [
      'for_the_game_of_the_instance',
      { gameVersions: ['1.21.4'], loaders: ['fabric'] },
      'for-game',
    ],
    [
      'when_the_locks_are_off_and_nothing_is_picked',
      { unlockedGameVersion: true, unlockedLoader: true },
      'newest',
    ],
  ])('should_take_the_newest_%s', (_, filters, expected) => {
    expect(pickDefaultVersion(versions, 'mod', filters, instance)?.id).toBe(
      expected,
    );
  });

  it('should_take_the_newest_when_none_is_for_the_instance', () => {
    const filters = { gameVersions: ['1.7.10'], loaders: ['fabric'] };
    const target = { gameVersion: '1.7.10', loader: 'fabric' } as const;

    expect(pickDefaultVersion(versions, 'mod', filters, target)?.id).toBe(
      'newest',
    );
  });

  it('should_pick_nothing_from_an_empty_list', () => {
    expect(pickDefaultVersion([], 'mod', undefined, instance)).toBeUndefined();
  });
});

describe('findMisfit', () => {
  it('should_name_an_obvious_mismatch', () => {
    expect(
      findMisfit('mod', { loaders: ['forge'], gameVersions: [] }, instance),
    ).toEqual({ kind: 'loader', loaders: ['forge'] });
    expect(
      findMisfit('mod', { loaders: [], gameVersions: ['1.20.1'] }, instance),
    ).toEqual({ kind: 'gameVersion' });
  });

  it('should_call_nothing_unsuitable_that_is_not_known', () => {
    expect(
      findMisfit('mod', { loaders: [], gameVersions: [] }, instance),
    ).toBeUndefined();
    // Only mods depend on a loader.
    expect(
      findMisfit('shaderpack', { loaders: ['iris'] }, instance),
    ).toBeUndefined();
  });
});
