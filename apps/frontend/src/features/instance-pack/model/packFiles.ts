import type {
  PackCopyDto,
  PackCopySideDto,
  PackFileChoiceDto,
  PackFileVersionDto,
} from '@/platform/bindings/instance';

export type PackCopySide = PackCopySideDto;

export type PackCopy = PackCopyDto;

export type PackFile = PackFileChoiceDto;

/** What a version is to the user, unique among the versions of a file. */
type PackFileRole = PackCopySide | 'newer' | 'older';

export type PackFileOption = PackFileVersionDto & { role: PackFileRole };

const versionInPlace = (file: PackFile) =>
  file.versions.find((version) => version.inPlace);

const copyOf = (file: PackFile, side: PackCopySide) =>
  file.versions.find((version) => !version.inPlace && version.side === side);

/** The versions to choose from, under names and in an order that a choice does not change. */
export const getPackFileOptions = (file: PackFile): PackFileOption[] => {
  const older = file.versions.find((version) => version.isOlder);

  const roleOf = (version: PackFileVersionDto): PackFileRole => {
    if (version === older) {
      return 'older';
    }

    return version.side === older?.side ? 'newer' : version.side;
  };

  const order: PackFileRole[] = ['newer', 'older', 'mine', 'pack'];

  return file.versions
    .map((version) => ({ ...version, role: roleOf(version) }))
    .sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role));
};

/**
 * Whether the file is only the user's and not in the instance: one they deleted, or one an update
 * set aside. Such a file is put back on its own, not along with all of theirs.
 */
const isSetAside = (file: PackFile) =>
  file.versions.every((version) => !version.inPlace && version.side === 'mine');

/** The copies to put in so that every file is of this side, where there is such a version. */
export const copiesToTake = (
  files: PackFile[],
  side: PackCopySide,
): PackCopy[] =>
  files
    .filter(
      (file) =>
        !isSetAside(file) &&
        versionInPlace(file)?.side !== side &&
        copyOf(file, side),
    )
    .map(({ path }) => ({ side, path }));

/** How many other versions are gone for good once the copies are put in. */
export const countLostVersions = (files: PackFile[], copies: PackCopy[]) =>
  copies.filter(({ path, side }) => {
    const file = files.find((candidate) => candidate.path === path);

    return file && copyOf(file, side)?.dropsCopy;
  }).length;
