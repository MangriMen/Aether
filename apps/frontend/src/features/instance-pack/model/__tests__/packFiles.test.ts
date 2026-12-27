import { describe, expect, it } from 'vitest';

import {
  copiesToTake,
  countLostVersions,
  getPackFileOptions,
  type PackCopySide,
  type PackFile,
} from '../packFiles';

const version = (side: PackCopySide, inPlace: boolean, dropsOlder = false) => ({
  side,
  inPlace,
  dropsOlder,
  location: '',
});

const file = (path: string, ...versions: PackFile['versions']): PackFile => ({
  path,
  versions,
});

const MINE_IN = file('mine-in', version('mine', true), version('pack', false));
const PACK_IN = file('pack-in', version('pack', true), version('mine', false));
const EDITED_AGAIN = file(
  'edited-again',
  version('mine', true),
  version('mine', false),
  version('pack', false, true),
);
const DROPPED = file('dropped', version('mine', false));

const FILES = [MINE_IN, PACK_IN, EDITED_AGAIN, DROPPED];

const rolesOf = (of: PackFile) =>
  getPackFileOptions(of).map((option) => option.role);

describe('getPackFileOptions', () => {
  it('should_keep_the_order_when_the_versions_are_exchanged', () => {
    expect(rolesOf(MINE_IN)).toEqual(['mine', 'pack']);
    expect(rolesOf(PACK_IN)).toEqual(['mine', 'pack']);
  });

  it('should_tell_the_file_in_place_from_an_older_one_of_the_same_side', () => {
    expect(rolesOf(EDITED_AGAIN)).toEqual(['current', 'previous', 'pack']);
  });

  it('should_offer_only_the_copy_when_the_file_is_not_in_the_instance', () => {
    expect(rolesOf(DROPPED)).toEqual(['mine']);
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
      { side: 'pack', path: 'edited-again' },
    ]);
  });
});

describe('countLostVersions', () => {
  it('should_count_the_files_whose_older_version_gives_its_place', () => {
    expect(countLostVersions(FILES, copiesToTake(FILES, 'pack'))).toBe(1);
    expect(countLostVersions(FILES, copiesToTake(FILES, 'mine'))).toBe(0);
  });
});
