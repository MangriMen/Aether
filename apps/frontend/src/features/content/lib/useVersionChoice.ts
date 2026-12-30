import { createMemo, createSignal } from 'solid-js';

import type { Instance } from '@/features/instance';

import { isUnsupportedOperationError } from '@/features/errors';

import type {
  ContentFilters,
  ContentItem,
  ContentVersion,
  ProviderId,
} from '../model/contentItem';

import { useContentVersions } from '../api/contentQueries';
import {
  findMisfit,
  offeredVersions,
  pickDefaultVersion,
} from '../model/contentFit';

export type VersionChoiceOptions = {
  item: ContentItem;
  providerId: ProviderId;
  filters?: ContentFilters;
  instance: Pick<Instance, 'gameVersion' | 'loader'>;
  /** The version the user named before the choice. */
  askedId?: ContentVersion['id'];
};

/** The versions of an item to install one of into an instance, and the one chosen. */
export const useVersionChoice = (options: VersionChoiceOptions) => {
  const list = useContentVersions(() => ({
    contentId: options.item.id,
    providerId: { ...options.providerId },
  }));

  // The provider lists no versions: there is no choice, and it picks one itself.
  const isUnlisted = () =>
    list.isFailed() && isUnsupportedOperationError(list.error());

  const versions = createMemo(() =>
    offeredVersions(
      list.data() ?? [],
      options.item.contentType,
      options.askedId,
    ),
  );

  const [chosen, choose] = createSignal<ContentVersion>();

  const selected = createMemo(
    () =>
      chosen() ??
      versions().find(({ id }) => id === options.askedId) ??
      pickDefaultVersion(
        versions(),
        options.item.contentType,
        options.filters,
        options.instance,
      ),
  );

  // Another version than the named one, which does run there: nothing to warn of.
  const isFitting = createMemo(() => {
    const version = selected();

    return (
      version !== undefined &&
      version.id !== options.askedId &&
      version.gameVersions.length > 0 &&
      !findMisfit(options.item.contentType, version, options.instance)
    );
  });

  // The named version needs no list to be installed.
  const versionId = () => selected()?.id ?? options.askedId;

  return {
    list,
    versions,
    selected,
    choose,
    isUnlisted,
    isFitting,
    versionId,
    canInstall: () => isUnlisted() || versionId() !== undefined,
  };
};
