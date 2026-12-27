import { describe, expect, it } from 'vitest';

import type { ModLoader } from '@/features/minecraft';

import {
  getGameChange,
  getListedGameChange,
  isDowngrade,
} from '../packUpdateTexts';

const INSTANCE = { gameVersion: '1.21', loader: 'fabric' } as const;

const update = (gameVersion: string, modLoader: 'fabric' | 'neoforge') => ({
  status: 'available' as const,
  versionId: 'v2',
  versionName: null,
  gameVersion,
  modLoader,
});

const listed = (gameVersions: string[], loaders: ModLoader[] = ['fabric']) => ({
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

describe('getListedGameChange', () => {
  it('should_say_nothing_when_the_version_lists_no_game', () => {
    expect(getListedGameChange(INSTANCE, listed([]))).toBeUndefined();
  });

  it('should_keep_the_loader_when_the_version_lists_it_among_others', () => {
    expect(
      getListedGameChange(INSTANCE, listed(['1.21'], ['neoforge', 'fabric'])),
    ).toBeUndefined();
  });

  it('should_name_the_loader_of_the_version_when_the_current_one_is_not_listed', () => {
    expect(
      getListedGameChange(INSTANCE, listed(['1.21'], ['neoforge'])),
    ).toEqual({ isCertain: true, game: 'Minecraft 1.21 (NeoForge)' });
  });
});

describe('isDowngrade', () => {
  const published = (month: number, gameVersions = ['1.21']) => ({
    datePublished: `2026-0${month}-01T00:00:00Z`,
    gameVersions,
  });

  it.each([
    ['published_later', published(3), published(2), false],
    ['published_earlier', published(1), published(2), true],
    ['for_an_older_game', published(3, ['1.9.4', '1.20']), published(2), true],
    ['also_for_the_game', published(3, ['1.20', '1.21']), published(2), false],
    ['against_an_unknown_one', published(3), undefined, true],
  ])(
    'should_tell_a_downgrade_when_the_version_is_%s',
    (_, version, installed, expected) => {
      expect(isDowngrade(INSTANCE, version, installed)).toBe(expected);
    },
  );
});
