import { describe, expect, it } from 'vitest';

import {
  copiesToTake,
  countLostVersions,
  getPackFileOptions,
  type PackCopySide,
  type PackFile,
} from '../packFiles';

const file = (
  path: string,
  inPlace: PackCopySide | undefined,
  ...copies: PackCopySide[]
): PackFile => ({
  path,
  versions: [
    ...(inPlace ? [{ side: inPlace, inPlace: true, location: '' }] : []),
    ...copies.map((side) => ({ side, inPlace: false, location: '' })),
  ],
});

const rolesOf = (of: PackFile) =>
  getPackFileOptions(of).map((option) => option.role);

describe('getPackFileOptions', () => {
  it('should_keep_the_order_when_the_versions_are_exchanged', () => {
    expect(rolesOf(file('a', 'mine', 'pack'))).toEqual(['mine', 'pack']);
    expect(rolesOf(file('a', 'pack', 'mine'))).toEqual(['mine', 'pack']);
  });

  it('should_tell_the_file_in_place_from_an_older_one_of_the_same_side', () => {
    expect(rolesOf(file('a', 'mine', 'mine', 'pack'))).toEqual([
      'current',
      'previous',
      'pack',
    ]);
    expect(rolesOf(file('a', 'pack', 'mine', 'pack'))).toEqual([
      'current',
      'previous',
      'mine',
    ]);
  });

  it('should_offer_only_the_copy_when_the_file_is_not_in_the_instance', () => {
    expect(rolesOf(file('a', undefined, 'mine'))).toEqual(['mine']);
  });
});

const FILES = [
  file('mine-in', 'mine', 'pack'),
  file('pack-in', 'pack', 'mine'),
  file('edited-again', 'mine', 'mine', 'pack'),
  file('dropped', undefined, 'mine'),
];

describe('copiesToTake', () => {
  it('should_take_only_the_files_that_are_not_of_the_side_yet', () => {
    expect(copiesToTake(FILES, 'mine')).toEqual([
      { side: 'mine', path: 'pack-in' },
      { side: 'mine', path: 'dropped' },
    ]);
    expect(copiesToTake(FILES, 'pack')).toEqual([
      { side: 'pack', path: 'mine-in' },
      { side: 'pack', path: 'edited-again' },
    ]);
  });
});

describe('countLostVersions', () => {
  it('should_count_the_files_whose_older_version_gives_its_place', () => {
    expect(countLostVersions(FILES, copiesToTake(FILES, 'pack'))).toBe(1);
    expect(countLostVersions(FILES, copiesToTake(FILES, 'mine'))).toBe(0);
  });

  it('should_count_nothing_when_the_older_version_itself_is_taken', () => {
    expect(
      countLostVersions(FILES, [{ side: 'mine', path: 'edited-again' }]),
    ).toBe(0);
  });
});
