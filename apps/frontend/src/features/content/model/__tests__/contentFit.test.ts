import { describe, expect, it } from 'vitest';

import type { ContentVersion } from '../contentItem';

import { findMisfit, pickDefaultVersion } from '../contentFit';

const instance = { gameVersion: '1.21.4', loader: 'fabric' } as const;

const version = (
  id: string,
  gameVersion: string,
  loader: string,
  versionType = 'release',
) =>
  ({
    id,
    gameVersions: [gameVersion],
    loaders: [loader],
    versionType,
    files: [],
  }) as unknown as ContentVersion;

describe('pickDefaultVersion', () => {
  // The instance is on 1.21.4 with Fabric; each list is newest first.
  it.each([
    [
      'the_game_of_the_instance_over_a_newer_version',
      [version('newer', '26.4', 'fabric'), version('ok', '1.21.4', 'fabric')],
      undefined,
    ],
    [
      'the_game_of_the_instance_over_the_filters',
      [version('picked', '26.4', 'fabric'), version('ok', '1.21.4', 'fabric')],
      { gameVersions: ['26.4'] },
    ],
    [
      'the_game_of_the_instance_over_its_loader',
      [version('loader', '26.4', 'fabric'), version('ok', '1.21.4', 'forge')],
      undefined,
    ],
    [
      'the_loader_of_the_instance_over_a_release',
      [
        version('forge', '1.21.4', 'forge'),
        version('ok', '1.21.4', 'fabric', 'beta'),
      ],
      undefined,
    ],
    [
      'the_filters_over_a_release_where_the_game_is_not_there',
      [
        version('release', '26.4', 'fabric'),
        version('ok', '1.20.1', 'fabric', 'beta'),
      ],
      { gameVersions: ['1.20.1'] },
    ],
    [
      'a_release_over_a_newer_beta_and_alpha',
      [
        version('alpha', '1.21.4', 'fabric', 'alpha'),
        version('beta', '1.21.4', 'fabric', 'beta'),
        version('ok', '1.21.4', 'fabric'),
      ],
      undefined,
    ],
    [
      'a_beta_where_there_is_no_release',
      [
        version('ok', '1.21.4', 'fabric', 'beta'),
        version('older', '1.21.4', 'fabric', 'alpha'),
      ],
      undefined,
    ],
  ])('should_prefer_%s', (_, versions, filters) => {
    expect(pickDefaultVersion(versions, 'mod', filters, instance)?.id).toBe(
      'ok',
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

  it('should_not_name_the_loader_of_a_mod_that_is_a_datapack_too', () => {
    const project = {
      loaders: ['forge'],
      gameVersions: ['1.21.4'],
      alsoDatapack: true,
    };

    expect(findMisfit('mod', project, instance)).toBeUndefined();
    expect(
      findMisfit('mod', { ...project, gameVersions: ['1.20.1'] }, instance),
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
