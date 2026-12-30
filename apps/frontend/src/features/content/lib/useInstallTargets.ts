import { createMemo, createSignal, snapshot, type Accessor } from 'solid-js';

import type { Instance } from '@/features/instance';

import { useInstances } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';

import type {
  ContentFilters,
  ContentItem,
  ProviderId,
} from '../model/contentItem';
import type { ContentManager } from '../model/contentManager';

import { useCheckCompatibility } from '../api/contentQueries';
import {
  findMisfit,
  fitsInstance,
  type AskedVersion,
} from '../model/contentFit';
import { findInstances } from '../model/installTargets';
import { getMisfitText } from '../model/misfitText';
import { showUnsuitableContent } from '../ui/showUnsuitableContent';
import { usePreviewedInstall } from './usePreviewedInstall';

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
  const previewInstall = usePreviewedInstall();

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

  // A change of the set of instances asks anew: the answers at hand stay meanwhile, so the
  // list does not give way to a skeleton under the pointer.
  const answers = createMemo<ReturnType<typeof check.data>>((previous) =>
    check.isFailed() ? undefined : (check.data() ?? previous),
  );

  const isFit = (instance: Instance) =>
    fitsInstance({
      content: options.item,
      version: options.version,
      target: instance,
      providerId: providerId(),
      check: {
        answer: answers()?.[instance.id],
        error: check.isFailed() ? check.error() : undefined,
      },
    });

  const found = createMemo(() =>
    findInstances(instances.data() ?? [], query()),
  );

  /** Only with an answer of the provider: without one there is one list, with no verdicts. */
  const sections = createMemo(() => {
    const current = answers();

    if (!current) {
      return undefined;
    }

    // One that has just appeared is listed once it is answered for: until then it would
    // pass for fitting.
    const listed = found().filter(
      (instance) => !check.isLoading() || current[instance.id],
    );

    return {
      fitting: listed.filter((instance) => isFit(instance)),
      unfitting: listed.filter((instance) => !isFit(instance)),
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

  // Those asked about: their rows wait, a second press does nothing.
  const [asking, setAsking] = createSignal<ReadonlySet<Instance['id']>>(
    new Set(),
  );
  // Beside the signal: a second press in the same tick does not see it yet.
  const inAsking = new Set<Instance['id']>();

  const installFitting = async (instance: Instance) => {
    const provider = providerId();
    const { manager } = options;
    const item = snapshot(options.item);
    const install = () => manager.installContent(item, instance.id);

    const previewed =
      provider &&
      previewInstall({
        item,
        contentVersion: options.version?.id,
        providerId: provider,
        instanceId: instance.id,
        instance: snapshot(instance),
      });

    if (!previewed) {
      install();

      return;
    }

    if (inAsking.has(instance.id)) {
      return;
    }

    inAsking.add(instance.id);
    setAsking(new Set(inAsking));

    try {
      await previewed(install);
    } finally {
      inAsking.delete(instance.id);
      setAsking(new Set(inAsking));
    }
  };

  const install = (instance: Instance) => {
    if (isFit(instance)) {
      void installFitting(instance);

      return;
    }

    const item = snapshot(options.item);
    const version = options.version && snapshot(options.version);
    const { manager } = options;

    showUnsuitableContent({
      item,
      version,
      instance,
      instanceId: instance.id,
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
    isAsking: (instance: Instance) => asking().has(instance.id),
    isLoading: () => instances.isLoading() || (check.isLoading() && !answers()),
  };
};
