import { describe, expect, it } from 'vitest';

import { getGameChange } from '../packUpdateTexts';

const INSTANCE = { gameVersion: '1.21', loader: 'fabric' } as const;

const update = (gameVersion: string, modLoader: 'fabric' | 'neoforge') => ({
  status: 'available' as const,
  versionId: 'v2',
  versionName: null,
  gameVersion,
  modLoader,
});

const listed = (gameVersions: string[], loaders = ['fabric']) => ({
  gameVersions,
  loaders,
});

describe('getGameChange', () => {
  it('should_say_nothing_when_the_only_listed_game_and_loader_are_kept', () => {
    expect(
      getGameChange(INSTANCE, update('1.21', 'fabric'), listed(['1.21'])),
    ).toBeUndefined();
  });

  it.each([
    ['the_only_game_differs', listed(['1.21.1']), 'fabric', '1.21.1 (Fabric)'],
    [
      'no_listed_game_is_the_current_one',
      listed(['1.21.1', '1.21.2']),
      'fabric',
      '1.21.1 / 1.21.2 (Fabric)',
    ],
    [
      'the_loader_differs',
      listed(['1.21', '1.21.1'], ['neoforge']),
      'neoforge',
      '1.21 / 1.21.1 (NeoForge)',
    ],
  ] as const)(
    'should_be_certain_of_a_change_when_%s',
    (_, support, loader, game) => {
      expect(
        getGameChange(
          INSTANCE,
          update(support.gameVersions[0]!, loader),
          support,
        ),
      ).toEqual({ isCertain: true, game: `Minecraft ${game}` });
    },
  );

  it('should_only_allow_for_a_change_when_the_current_game_is_one_of_several', () => {
    expect(
      getGameChange(
        INSTANCE,
        update('1.21', 'fabric'),
        listed(['1.21', '1.21.1']),
      ),
    ).toEqual({ isCertain: false, game: 'Minecraft 1.21 / 1.21.1 (Fabric)' });
  });

  it('should_only_allow_for_a_change_when_the_version_is_not_listed', () => {
    expect(
      getGameChange(INSTANCE, update('1.21', 'fabric'), undefined),
    ).toEqual({ isCertain: false, game: 'Minecraft 1.21 (Fabric)' });
  });
});
