import type { ModLoader } from '@/features/minecraft';

import { isModLoader, MOD_LOADERS } from '@/features/minecraft';

import type { ContentVersion } from './contentItem';

import {
  dependsOnLoader,
  offeredVersions,
  type ContentFitFacts,
} from './contentFit';
import { ContentType } from './contentType';

/**
 * What an instance can run for the content to go into it: the loaders it may have, each with
 * its game versions, `undefined` where any one does.
 */
export type ContentSupport = ReadonlyMap<
  ModLoader,
  ReadonlySet<string> | undefined
>;

/**
 * The versions that tell which pairs of loader and game version exist. None where the list says
 * nothing about it, as a mod whose versions name no loader the launcher knows. The datapack
 * versions of a mod that is one too count for every loader.
 */
const tellingVersions = (
  { contentType, alsoDatapack }: ContentFitFacts & { contentType: ContentType },
  versions: readonly ContentVersion[],
): readonly ContentVersion[] => {
  const offered = offeredVersions(versions, contentType);

  return contentType === ContentType.Mod
    ? offered.filter((version) =>
        dependsOnLoader(contentType, version)
          ? version.loaders.some(isModLoader)
          : alsoDatapack,
      )
    : offered;
};

/** An empty list means "not known", as for `findMisfit`. */
const supportedLoaders = (
  contentType: ContentType,
  facts: ContentFitFacts,
): readonly ModLoader[] =>
  dependsOnLoader(contentType, facts) && facts.loaders?.length
    ? facts.loaders.filter(isModLoader)
    : MOD_LOADERS;

export const getContentSupport = ({
  item,
  version,
  versions,
}: {
  /** The project as the search has it: all there is until the versions are listed. */
  item: ContentFitFacts & { contentType: ContentType };
  /** The version asked for, if one was. */
  version: ContentFitFacts | undefined;
  versions: readonly ContentVersion[] | undefined;
}): ContentSupport => {
  const { contentType } = item;
  const listed = tellingVersions(item, versions ?? []);
  const projectFacts = listed.length > 0 ? listed : [item];
  const support = new Map<ModLoader, Set<string> | undefined>();

  for (const facts of version ? [version] : projectFacts) {
    const gameVersions = facts.gameVersions ?? [];

    for (const loader of supportedLoaders(contentType, facts)) {
      const known = support.get(loader);

      // Already any version.
      if (support.has(loader) && !known) {
        continue;
      }

      support.set(
        loader,
        gameVersions.length > 0
          ? new Set([...(known ?? []), ...gameVersions])
          : undefined,
      );
    }
  }

  return support;
};

export const supportsGameVersion = (
  support: ContentSupport,
  loader: ModLoader,
  gameVersion: string,
): boolean =>
  support.has(loader) && (support.get(loader)?.has(gameVersion) ?? true);
