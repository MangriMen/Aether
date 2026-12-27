import { describe, expect, it } from 'vitest';

import {
  copiesToTake,
  countLostVersions,
  getPackFileOptions,
  type PackCopySide,
  type PackFile,
} from '../packFiles';

type Version = PackFile['versions'][number];

const version = (side: PackCopySide, more: Partial<Version> = {}): Version => ({
  side,
  inPlace: false,
  isOlder: false,
  dropsCopy: false,
  location: '',
  ...more,
});

const file = (path: string, ...versions: Version[]): PackFile => ({
  path,
  versions,
  removal: null,
});

const IN_PLACE = { inPlace: true };

const MINE_IN = file('mine-in', version('mine', IN_PLACE), version('pack'));
const PACK_IN = file('pack-in', version('pack', IN_PLACE), version('mine'));
const NEWER_IN = file(
  'newer-in',
  version('mine', IN_PLACE),
  version('mine', { isOlder: true }),
  version('pack', { dropsCopy: true }),
);
const OLDER_IN = file(
  'older-in',
  version('mine', { inPlace: true, isOlder: true }),
  version('mine'),
  version('pack', { dropsCopy: true }),
);
const DROPPED = file('dropped', version('mine'));

const FILES = [MINE_IN, PACK_IN, NEWER_IN, DROPPED];

/** The names of the versions, the one in place marked. */
const optionsOf = (of: PackFile) =>
  getPackFileOptions(of).map(
    (option) => option.role + (option.inPlace ? '*' : ''),
  );

describe('getPackFileOptions', () => {
  it('should_keep_names_and_order_when_the_versions_are_exchanged', () => {
    expect(optionsOf(MINE_IN)).toEqual(['mine*', 'pack']);
    expect(optionsOf(PACK_IN)).toEqual(['mine', 'pack*']);
    expect(optionsOf(NEWER_IN)).toEqual(['newer*', 'older', 'pack']);
    expect(optionsOf(OLDER_IN)).toEqual(['newer', 'older*', 'pack']);
  });

  it('should_offer_only_the_copy_when_the_file_is_not_in_the_instance', () => {
    expect(optionsOf(DROPPED)).toEqual(['mine']);
  });
});

describe('copiesToTake', () => {
  it('should_take_only_the_files_that_are_not_of_the_side_yet', () => {
    expect(copiesToTake(FILES, 'mine')).toEqual([
      { side: 'mine', path: 'pack-in' },
      { side: 'mine', path: 'dropped' },
    ]);
    expect(copiesToTake(FILES, 'pack')).toEqual([
      { side: 'pack', path: 'mine-in' },
      { side: 'pack', path: 'newer-in' },
    ]);
  });
});

describe('countLostVersions', () => {
  it('should_count_the_files_whose_other_copy_gives_its_place', () => {
    expect(countLostVersions(FILES, copiesToTake(FILES, 'pack'))).toBe(1);
    expect(countLostVersions(FILES, copiesToTake(FILES, 'mine'))).toBe(0);
  });
});
