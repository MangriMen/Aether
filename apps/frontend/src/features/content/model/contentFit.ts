import type { Instance } from '@/features/instance';
import type { ModLoader } from '@/features/minecraft';

import { isUnsupportedOperationError } from '@/features/errors';

import type { ContentCompatibilityResult } from './compatibility';

import {
  isBuiltInProvider,
  type ContentFilters,
  type ContentVersion,
  type ProviderId,
} from './contentItem';
import { ContentType } from './contentType';

export type ContentFitTarget = Pick<Instance, 'gameVersion' | 'loader'>;

/** What a project or one of its versions says it runs on. */
export type ContentFitFacts = {
  gameVersions?: readonly string[] | null;
  loaders?: readonly string[] | null;
  /** Of a project: it also comes as a datapack, which needs none of the loaders. */
  alsoDatapack?: boolean;
  /** Of a version: says whether it is a mod or a datapack. */
  files?: readonly { fileName: string; primary: boolean }[];
};

/** The version the user named for an install. */
export type AskedVersion = Pick<ContentVersion, 'id' | 'contentId'> &
  ContentFitFacts & { versionNumber?: string };

export type ContentMisfit =
  | { kind: 'loader'; loaders: ModLoader[] }
  | { kind: 'gameVersion' };

/** The file an install takes. */
const mainFileName = (files: ContentFitFacts['files']): string =>
  (files?.find((file) => file.primary) ?? files?.[0])?.fileName.toLowerCase() ??
  '';

/**
 * Only mods depend on a loader. A project may be both a mod and a datapack, and a
 * version of it tells which by its file: a datapack is a zip, a mod a jar.
 */
export const dependsOnLoader = (
  contentType: ContentType,
  facts: ContentFitFacts,
): boolean => {
  if (
    facts.alsoDatapack ||
    (contentType !== ContentType.Mod && contentType !== ContentType.DataPack)
  ) {
    return false;
  }

  const fileName = mainFileName(facts.files);

  if (fileName.endsWith('.zip')) {
    return false;
  }

  return fileName.endsWith('.jar') || contentType === ContentType.Mod;
};

/**
 * Why the content obviously does not run in the instance. An empty list means
 * "not known".
 */
export const findMisfit = (
  contentType: ContentType,
  facts: ContentFitFacts,
  target: ContentFitTarget,
): ContentMisfit | undefined => {
  const loaders = (facts.loaders ?? []) as ModLoader[];

  if (
    dependsOnLoader(contentType, facts) &&
    loaders.length > 0 &&
    !loaders.includes(target.loader)
  ) {
    return { kind: 'loader', loaders };
  }

  const gameVersions = facts.gameVersions ?? [];

  if (gameVersions.length > 0 && !gameVersions.includes(target.gameVersion)) {
    return { kind: 'gameVersion' };
  }

  return undefined;
};

/**
 * Whether a version itself says it runs in the instance: stricter than finding no
 * misfit, for which an empty list is enough.
 */
export const isStatedToFit = (
  contentType: ContentType,
  version: ContentVersion,
  target: ContentFitTarget,
): boolean =>
  version.gameVersions.length > 0 &&
  (version.loaders.length > 0 || !dependsOnLoader(contentType, version)) &&
  !findMisfit(contentType, version, target);

const overlaps = (
  offered: readonly string[],
  wanted: readonly string[] | undefined,
): boolean =>
  !wanted?.length ||
  offered.length === 0 ||
  offered.some((value) => wanted.includes(value));

/**
 * The versions to choose from, newest first. A datapack is shipped as a zip; the
 * jar builds of the same project would be installed as a mod. A jar of a mod with
 * no loader, where others name theirs, is for a platform the launcher does not
 * know (a server plugin).
 */
export const offeredVersions = (
  versions: readonly ContentVersion[],
  contentType: ContentType,
  /** Offered whatever it is: the user has named it. */
  askedId?: ContentVersion['id'],
): ContentVersion[] => {
  const isZip = (version: ContentVersion) =>
    mainFileName(version.files).endsWith('.zip');
  const onlyZips = contentType === ContentType.DataPack && versions.some(isZip);
  const namesLoaders = versions.some((version) => version.loaders.length > 0);
  const isForeign = (version: ContentVersion) =>
    contentType === ContentType.Mod &&
    namesLoaders &&
    version.loaders.length === 0 &&
    mainFileName(version.files).endsWith('.jar');
  // A source may send anything for a date: such a version counts as the oldest.
  const published = (version: ContentVersion) =>
    Date.parse(version.datePublished) || 0;

  return versions
    .filter(
      (version) =>
        version.id === askedId ||
        ((!onlyZips || isZip(version)) && !isForeign(version)),
    )
    .sort((a, b) => published(b) - published(a));
};

/**
 * The version to offer for the instance: the newest left after the preferences,
 * in their order. One that would leave nothing is passed over.
 */
export const pickDefaultVersion = (
  /** Newest first, see `offeredVersions`. */
  versions: readonly ContentVersion[],
  contentType: ContentType,
  filters: ContentFilters | undefined,
  target: ContentFitTarget,
): ContentVersion | undefined => {
  const preferences: ((version: ContentVersion) => boolean)[] = [
    (version) => version.gameVersions.includes(target.gameVersion),
    // Without the game version: the loader counts where no version is for the instance's.
    ({ loaders, files }) =>
      !findMisfit(contentType, { loaders, files }, target),
    (version) =>
      overlaps(version.gameVersions, filters?.gameVersions) &&
      (contentType !== ContentType.Mod ||
        overlaps(version.loaders, filters?.loaders)),
    (version) => version.versionType === 'release',
  ];

  return preferences.reduce((left, isPreferred) => {
    const preferred = left.filter(isPreferred);

    return preferred.length > 0 ? preferred : left;
  }, versions)[0];
};

export type FitCheck = {
  /** What the provider said of the instance, if it said anything. */
  answer: ContentCompatibilityResult | undefined;
  /** Why the check failed. */
  error?: unknown;
};

/**
 * Whether content goes into an instance without a word: the one rule of every
 * install. An instance the provider did not answer for is not called unfit.
 */
export const fitsInstance = ({
  content,
  version,
  target,
  providerId,
  check: { answer, error },
}: {
  content: ContentFitFacts & { contentType: ContentType };
  /** The version asked for, if one was. */
  version: ContentFitFacts | undefined;
  target: ContentFitTarget;
  providerId: ProviderId | undefined;
  check: FitCheck;
}): boolean => {
  const misfit = findMisfit(content.contentType, version ?? content, target);

  if (error) {
    // A provider that cannot tell installs as asked. Otherwise the lists at hand decide.
    return isUnsupportedOperationError(error) || !misfit;
  }

  if (answer?.isCompatible === false) {
    return false;
  }

  // A plugin may answer for the whole project; the lists of a version are exact.
  return !(version && !isBuiltInProvider(providerId) && misfit);
};
