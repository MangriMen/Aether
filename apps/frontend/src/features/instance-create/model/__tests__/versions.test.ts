import { describe, expect, it } from 'vitest';

import type { MappedLoaderManifest, Version } from '@/features/minecraft';

import {
  getLoaderVersionsForGameVersion,
  sortVersionsByQuery,
} from '../versions';

const loader = (id: string) => ({
  id,
  url: `https://meta/${id}`,
  stable: true,
});

const quilt: MappedLoaderManifest = {
  gameVersions: {
    '1.21': { id: '1.21', stable: true, loaders: [], versionGroup: 'v1' },
    '26.3': { id: '26.3', stable: true, loaders: [], versionGroup: 'v2' },
    '1.20': {
      id: '1.20',
      stable: true,
      loaders: [loader('own')],
      versionGroup: null,
    },
    '1.19': { id: '1.19', stable: true, loaders: [], versionGroup: 'gone' },
  },
  versionGroups: {
    v1: { id: 'v1', loaders: [loader('0.29.0')] },
    v2: { id: 'v2', loaders: [loader('0.31.0')] },
  },
};

const quiltLoadersOf = (gameVersion: string) =>
  getLoaderVersionsForGameVersion('quilt', gameVersion, { quilt }).map(
    (item) => item.id,
  );

describe('sortVersionsByQuery', () => {
  const versions = ['1.21.8', '1.8.9', '1.21.1', '1.8', '1.8.8'].map(
    (id) => ({ id, type: 'release' }) as Version,
  );
  const sorted = (query: string) =>
    sortVersionsByQuery(versions, query).map((item) => item.id);

  it('should_put_the_exact_match_first_and_then_those_that_start_with_the_query', () => {
    expect(sorted(' 1.8 ')).toEqual([
      '1.8',
      '1.8.9',
      '1.8.8',
      '1.21.8',
      '1.21.1',
    ]);
  });

  it('should_keep_the_order_when_there_is_no_query', () => {
    expect(sortVersionsByQuery(versions, '  ')).toBe(versions);
  });
});

describe('getLoaderVersionsForGameVersion', () => {
  it('takes the loaders of the version group when a game version has one', () => {
    expect(quiltLoadersOf('1.21')).toEqual(['0.29.0']);
    expect(quiltLoadersOf('26.3')).toEqual(['0.31.0']);
  });

  it('takes the own loaders when a game version has no group', () => {
    expect(quiltLoadersOf('1.20')).toEqual(['own']);
  });

  it('returns nothing when the group or the game version is unknown', () => {
    expect(quiltLoadersOf('1.19')).toEqual([]);
    expect(quiltLoadersOf('1.0')).toEqual([]);
  });
});
