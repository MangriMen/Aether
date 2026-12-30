import type {
  ContentDependencyDto,
  ContentDependencyStatusDto,
  ContentInstallPreviewDto,
} from '@/platform/bindings/instance';

import type { ContentVersion } from './contentItem';

import { offeredVersions } from './contentFit';
import { ContentType } from './contentType';

type ContentDependency = ContentDependencyDto;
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

/** The disabled ones whose file has been enabled since the answer are there now. */
export const markEnabled = (
  dependencies: readonly ContentDependency[],
  enabledPaths: ReadonlySet<string>,
) =>
  dependencies.map((dependency) =>
    dependency.status === 'disabled' &&
    dependency.contentPath &&
    enabledPaths.has(dependency.contentPath)
      ? { ...dependency, status: 'installed' as const }
      : dependency,
  );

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

/** The version whose needs are told: the named one, else the newest release on offer. */
export const describedVersion = (
  versions: readonly ContentVersion[],
  contentType: ContentType,
  askedId: string | undefined,
): ContentVersion | undefined => {
  if (askedId) {
    return versions.find(({ id }) => id === askedId);
  }

  const offered = offeredVersions(versions, contentType);

  return (
    offered.find(({ versionType }) => versionType === 'release') ?? offered[0]
  );
};
