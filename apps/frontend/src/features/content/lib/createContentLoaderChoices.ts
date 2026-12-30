import { createMemo, snapshot, type Accessor } from 'solid-js';

import type { ModLoader } from '@/features/minecraft';

import {
  createLoaderChoices,
  type CreateInstanceChoices,
} from '@/features/instance-create';
import { isModLoader, MOD_LOADER_NAMES } from '@/features/minecraft';
import { formatAlternatives } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';

import type { ContentItem, ProviderId } from '../model/contentItem';

import { useContentVersions } from '../api/contentQueries';
import { type AskedVersion } from '../model/contentFit';
import {
  getContentSupport,
  supportsGameVersion,
} from '../model/contentSupport';
import { ContentType } from '../model/contentType';

export type ContentLoaderChoicesOptions = {
  item: ContentItem;
  /** Only what this version runs on can be chosen. */
  version?: AskedVersion;
  providerId: Accessor<ProviderId | undefined>;
};

/** What an instance made for the content may run: the rest is shown, and says why not. */
export const createContentLoaderChoices = (
  options: ContentLoaderChoicesOptions,
): CreateInstanceChoices => {
  const [{ t, locale }] = useTranslation();
  const all = createLoaderChoices();

  // A provider that lists no versions, or has not yet, leaves what the search said.
  const versions = useContentVersions(() => {
    const providerId = options.providerId();

    return providerId && !options.version
      ? { contentId: options.item.id, providerId: snapshot(providerId) }
      : undefined;
  });

  const support = createMemo(() =>
    getContentSupport({
      contentType: options.item.contentType,
      item: options.item,
      version: options.version,
      versions: versions.data(),
    }),
  );

  const gameVersions = (loader: ModLoader) =>
    all
      .gameVersions(loader)
      .filter(({ id }) => supportsGameVersion(support(), loader, id));

  const unavailableReason = (loader: ModLoader) => {
    if (!support().has(loader)) {
      const supported = [...support().keys()].filter((id) => id !== 'vanilla');

      return loader === 'vanilla' && supported.length > 0
        ? t('content.target.needsLoader', {
            loaders: formatAlternatives(
              supported.map((id) => MOD_LOADER_NAMES[id]),
              locale(),
            ),
          })
        : t('content.target.loaderUnsupported', {
            loader: MOD_LOADER_NAMES[loader],
          });
    }

    // A list still on its way says nothing.
    return !all.isLoading(loader) &&
      !all.hasLoadError(loader) &&
      gameVersions(loader).length === 0
      ? t('content.target.noGameVersions', { loader: MOD_LOADER_NAMES[loader] })
      : undefined;
  };

  return {
    ...all,
    loaders: () =>
      all.loaders().map((loader) => ({
        ...loader,
        unavailableReason: unavailableReason(loader.value),
      })),
    // The project names its main loader first.
    defaultLoader: () => {
      const named: readonly string[] =
        (options.version ?? options.item).loaders ?? [];

      // A shader needs a mod to draw it: without one the instance does not even list shaders.
      // Most name no loader the launcher knows.
      const preferred: readonly ModLoader[] =
        options.item.contentType === ContentType.ShaderPack ? ['fabric'] : [];

      return [...named.filter(isModLoader), ...preferred].find(
        (loader) => !unavailableReason(loader),
      );
    },
    allGameVersions: () =>
      all
        .allGameVersions()
        .filter(({ id }) =>
          [...support().keys()].some((loader) =>
            supportsGameVersion(support(), loader, id),
          ),
        ),
    gameVersions,
    missingVersionText: (loader, version, taken) =>
      t('content.target.versionMissing', {
        loader:
          loader === 'vanilla'
            ? (t('createInstance.noMods') ?? '')
            : MOD_LOADER_NAMES[loader],
        version,
        taken,
      }) ?? '',
  };
};
