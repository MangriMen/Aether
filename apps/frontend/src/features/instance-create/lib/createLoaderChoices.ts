import { MOD_LOADER_NAMES, MOD_LOADERS } from '@/features/minecraft';
import { useTranslation } from '@/shared/i18n';

import type { CreateInstanceChoices } from '../model/instanceChoices';

import { createLoaderManifests } from '../model/createLoaderManifests';
import {
  filterGameVersionsForLoader,
  getLoaderVersionsForGameVersion,
} from '../model/versions';

/** Everything that exists: the choices of the plain creation dialog. */
export const createLoaderChoices = (): CreateInstanceChoices => {
  const [{ t }] = useTranslation();
  const manifests = createLoaderManifests();

  return {
    loaders: () =>
      MOD_LOADERS.map((value) => ({
        value,
        name:
          value === 'vanilla'
            ? (t('createInstance.noMods') ?? '')
            : MOD_LOADER_NAMES[value],
      })),
    allGameVersions: manifests.gameVersions,
    gameVersions: (loader) =>
      filterGameVersionsForLoader(
        loader,
        manifests.gameVersions(),
        manifests.loaderVersions(),
      ),
    loaderVersions: (loader, gameVersion) =>
      getLoaderVersionsForGameVersion(
        loader,
        gameVersion,
        manifests.loaderVersions(),
      ),
    isLoading: manifests.isLoading,
    hasLoadError: manifests.hasLoadError,
    retry: manifests.retry,
    missingVersionText: (loader, version, taken) =>
      t('createInstance.versionMissing', {
        loader: MOD_LOADER_NAMES[loader],
        version,
        taken,
      }) ?? '',
  };
};
