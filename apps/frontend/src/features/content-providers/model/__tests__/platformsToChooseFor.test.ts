import { describe, expect, it } from 'vitest';

import type { PlatformProviders } from '../groupProvidersByPlatform';

import { platformsToChooseFor } from '../platformsToChooseFor';

const group = (platform: string, ...ids: string[]): PlatformProviders => ({
  platform,
  providers: ids.map((pluginId) => ({
    providerId: id(pluginId),
    name: pluginId,
  })),
});

const id = (pluginId: string) => ({ pluginId, capabilityId: 'cf' });

describe('platformsToChooseFor', () => {
  it('offers a platform served by several providers', () => {
    const groups = [group('modrinth', 'aether', 'p')];

    expect(platformsToChooseFor(groups, {})).toEqual(groups);
  });

  it('leaves out a platform with a single provider and no choice', () => {
    expect(
      platformsToChooseFor([group('modrinth', 'aether')], {
        modrinth: undefined,
      }),
    ).toEqual([]);
  });

  it('keeps a platform with a single provider when a choice is stored', () => {
    const groups = [group('curseforge', 'q')];

    expect(platformsToChooseFor(groups, { curseforge: id('p') })).toEqual(
      groups,
    );
  });

  it('keeps a chosen platform no provider serves any more', () => {
    expect(
      platformsToChooseFor([group('modrinth', 'aether')], {
        curseforge: id('p'),
      }),
    ).toEqual([group('curseforge')]);
  });

  it('keeps a platform whose stored choice cannot be read', () => {
    expect(platformsToChooseFor([], { curseforge: null })).toEqual([
      group('curseforge'),
    ]);
  });

  it('works without settings', () => {
    expect(
      platformsToChooseFor([group('modrinth', 'a', 'b')], undefined),
    ).toHaveLength(1);
  });
});
