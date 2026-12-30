import type {
  ContentDependencyDto,
  ContentDependencyStatusDto,
  ContentInstallPreviewDto,
} from '@/platform/bindings/instance';

import type { ContentVersion } from './contentItem';

import { ContentType } from './contentType';

export type ContentDependency = ContentDependencyDto;
type ContentDependencyStatus = ContentDependencyStatusDto;
export type InstallPreview = ContentInstallPreviewDto;

/** What the user should act on goes first. */
const STATUS_ORDER = [
  'missing',
  'disabled',
  'incompatible',
  'install',
  'other_version',
  'installed',
] as const satisfies readonly ContentDependencyStatus[];

/** Worth stopping a one-press install for. */
const PROBLEMS: readonly ContentDependencyStatus[] = [
  'missing',
  'disabled',
  'incompatible',
];

/** A modpack names everything itself, and packs of looks need nothing as a rule. */
export const previewsDependencies = (contentType: ContentType) =>
  contentType === ContentType.Mod || contentType === ContentType.DataPack;

export const groupDependencies = (dependencies: readonly ContentDependency[]) =>
  STATUS_ORDER.map((status) => ({
    status,
    dependencies: dependencies.filter(
      (dependency) => dependency.status === status,
    ),
  })).filter((group) => group.dependencies.length > 0);

export const hasProblems = (preview: InstallPreview) =>
  preview.dependencies.some(({ status }) => PROBLEMS.includes(status));

export const bringsDependencies = (preview: InstallPreview) =>
  preview.dependencies.some(({ status }) => status === 'install');

/**
 * What a version says it cannot run without. For where no instance is chosen yet: what of it is
 * there already is not known.
 */
export const requiredDependencies = (
  version: Pick<ContentVersion, 'dependencies'>,
) =>
  version.dependencies.filter(
    ({ dependencyType, contentId, fileName }) =>
      dependencyType === 'required' && Boolean(contentId ?? fileName),
  );

/** The version whose needs are told: the named one, else the newest release. */
export const describedVersion = <
  T extends Pick<ContentVersion, 'id' | 'versionType' | 'datePublished'>,
>(
  versions: readonly T[],
  askedId: string | undefined,
): T | undefined => {
  if (askedId) {
    return versions.find(({ id }) => id === askedId);
  }

  // Dates of one format: as text they sort by time.
  const newestFirst = [...versions].sort((a, b) =>
    b.datePublished.localeCompare(a.datePublished),
  );

  return (
    newestFirst.find(({ versionType }) => versionType === 'release') ??
    newestFirst[0]
  );
};
