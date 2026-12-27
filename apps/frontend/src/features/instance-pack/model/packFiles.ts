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
type PackFileRole = PackCopySide | 'current' | 'previous';

export type PackFileOption = PackFileVersionDto & { role: PackFileRole };

const versionInPlace = (file: PackFile) =>
  file.versions.find((version) => version.inPlace);

const copyOf = (file: PackFile, side: PackCopySide) =>
  file.versions.find((version) => !version.inPlace && version.side === side);

/** A copy of the same side as the file in place: an older version of it. */
const previousVersion = (file: PackFile) => {
  const inPlace = versionInPlace(file);

  return inPlace && copyOf(file, inPlace.side);
};

/** The versions to choose from, in an order that a choice does not change. */
export const getPackFileOptions = (file: PackFile): PackFileOption[] => {
  const previous = previousVersion(file);

  const roleOf = (version: PackFileVersionDto): PackFileRole => {
    if (previous && version.inPlace) {
      return 'current';
    }

    return version === previous ? 'previous' : version.side;
  };

  const order: PackFileRole[] = ['current', 'previous', 'mine', 'pack'];

  return file.versions
    .map((version) => ({ ...version, role: roleOf(version) }))
    .sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role));
};

/** The copies to put in so that every file is of this side, where there is such a version. */
export const copiesToTake = (
  files: PackFile[],
  side: PackCopySide,
): PackCopy[] =>
  files
    .filter((file) => versionInPlace(file)?.side !== side && copyOf(file, side))
    .map(({ path }) => ({ side, path }));

/**
 * How many older versions are gone once the copies are put in: one copy of a side is kept, and
 * the file taken out becomes it.
 */
export const countLostVersions = (files: PackFile[], copies: PackCopy[]) =>
  copies.filter(({ path, side }) => {
    const file = files.find((candidate) => candidate.path === path);
    const previous = file && previousVersion(file);

    return previous !== undefined && previous.side !== side;
  }).length;
