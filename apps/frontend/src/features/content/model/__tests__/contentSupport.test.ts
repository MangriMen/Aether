import { describe, expect, it } from 'vitest';

import type { ContentVersion } from '../contentItem';

import { getContentSupport, type ContentSupport } from '../contentSupport';

const version = (
  loaders: string[],
  gameVersions: string[],
  fileName = 'mod.jar',
) =>
  ({
    loaders,
    gameVersions,
    datePublished: '2026-01-01T00:00:00Z',
    files: [{ fileName, primary: true }],
  }) as unknown as ContentVersion;

const item = { loaders: ['fabric', 'forge'], gameVersions: ['1.21', '1.20'] };

const read = (support: ContentSupport) =>
  Object.fromEntries(
    [...support].map(([loader, versions]) => [
      loader,
      versions && [...versions].sort(),
    ]),
  );

describe('getContentSupport', () => {
  it('takes for a mod only the pairs its versions have', () => {
    const support = getContentSupport({
      contentType: 'mod',
      item,
      version: undefined,
      versions: [
        version(['fabric'], ['1.21']),
        version(['forge'], ['1.20']),
        // The datapack build of the project says nothing about loaders.
        version([], ['1.19'], 'pack.zip'),
      ],
    });

    expect(read(support)).toEqual({ fabric: ['1.21'], forge: ['1.20'] });
  });

  it('takes what the search said of a mod until its versions are listed', () => {
    const support = getContentSupport({
      contentType: 'mod',
      item,
      version: undefined,
      versions: undefined,
    });

    expect(read(support)).toEqual({
      fabric: ['1.20', '1.21'],
      forge: ['1.20', '1.21'],
    });
  });

  it('limits a resource pack to its game versions only', () => {
    const support = getContentSupport({
      contentType: 'resourcepack',
      item: { loaders: [], gameVersions: ['1.21'] },
      version: undefined,
      versions: undefined,
    });

    expect(read(support)).toEqual({
      vanilla: ['1.21'],
      forge: ['1.21'],
      fabric: ['1.21'],
      quilt: ['1.21'],
      neoforge: ['1.21'],
    });
  });

  it('takes only what the version asked for runs on', () => {
    const support = getContentSupport({
      contentType: 'mod',
      item,
      version: version(['quilt'], ['1.19']),
      versions: [version(['fabric'], ['1.21'])],
    });

    expect(read(support)).toEqual({ quilt: ['1.19'] });
  });
});
