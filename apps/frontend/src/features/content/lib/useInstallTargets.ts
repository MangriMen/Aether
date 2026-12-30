import { createMemo, snapshot, type Accessor } from 'solid-js';

import type { Instance } from '@/features/instance';

import { useInstances } from '@/features/instance';
import { showDialog } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';

import type {
  ContentFilters,
  ContentItem,
  ProviderId,
} from '../model/contentItem';
import type { ContentManager } from '../model/contentManager';
import type { AskedVersion } from './useCheckedInstall';

import { useCheckCompatibility } from '../api/contentQueries';
import {
  findMisfit,
  fitsInstance,
  UNSUITABLE_CONTENT_DIALOG,
} from '../model/contentFit';
import { findInstances } from '../model/installTargets';
import { getMisfitText } from '../model/misfitText';
import { UnsuitableContentDialog } from '../ui/UnsuitableContentDialog';

export type InstallTargetsOptions = {
  item: ContentItem;
  /** Only this version is checked and installed; any version of the item without it. */
  version?: AskedVersion;
  filters?: ContentFilters;
  manager: ContentManager;
};

/**
 * The instances to install content into: which of them it fits, as far as the
 * provider can tell, and the install into one.
 */
export const useInstallTargets = (
  options: InstallTargetsOptions,
  query: Accessor<string>,
) => {
  const [{ t, locale }] = useTranslation();
  const instances = useInstances();

  // Copies: they go into a command and a dialog, where reading a store proxy is untracked.
  const providerId = (): ProviderId | undefined =>
    snapshot(options.manager.providerId());

  const check = useCheckCompatibility(
    () => instances.data()?.map((instance) => instance.id) ?? [],
    () => ({
      providerId: providerId(),
      contentItem: snapshot(options.item),
      versionId: options.version?.id ?? null,
    }),
  );

  const isFit = (instance: Instance) =>
    fitsInstance({
      content: options.item,
      version: options.version,
      target: instance,
      providerId: providerId(),
      check: {
        answer: check.data()?.[instance.id],
        error: check.isFailed() ? check.error() : undefined,
      },
    });

  const found = createMemo(() =>
    findInstances(instances.data() ?? [], query()),
  );

  /** Only with an answer of the provider: without one there is one list, with no verdicts. */
  const sections = createMemo(() => {
    if (!check.data()) {
      return undefined;
    }

    return {
      fitting: found().filter((instance) => isFit(instance)),
      unfitting: found().filter((instance) => !isFit(instance)),
    };
  });

  const reason = (instance: Instance) =>
    getMisfitText(t, locale(), {
      misfit: findMisfit(
        options.item.contentType,
        options.version ?? options.item,
        instance,
      ),
      contentType: options.item.contentType,
      isVersion: Boolean(options.version),
      target: instance,
    });

  const install = (instance: Instance) => {
    if (isFit(instance)) {
      options.manager.installContent(options.item, instance.id);

      return;
    }

    const item = snapshot(options.item);
    const version = options.version && snapshot(options.version);
    const { manager } = options;

    showDialog(UNSUITABLE_CONTENT_DIALOG, UnsuitableContentDialog, {
      item,
      version,
      instance: {
        name: instance.name,
        gameVersion: instance.gameVersion,
        loader: instance.loader,
      },
      providerId: providerId()!,
      filters: options.filters,
      onInstall: (versionId) =>
        manager.installContent(item, instance.id, versionId),
    });
  };

  return {
    instances,
    found,
    sections,
    reason,
    install,
    isLoading: () => instances.isLoading() || check.isLoading(),
  };
};
