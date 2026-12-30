import { Show } from 'solid-js';

import type { ModdedLoaderVersion } from '@/features/minecraft';

import { useTranslation } from '@/shared/i18n';
import { Badge } from '@/shared/ui-kit';

import {
  LOADER_VERSION_LATEST,
  LOADER_VERSION_STABLE,
} from '../model/selection';
import {
  VirtualizedVersionSelect,
  type VirtualizedVersionSelectProps,
} from './VirtualizedVersionSelect';

/** Stands for the loader version of a loader that has none. */
export const LOADER_VERSION_NOT_NEEDED = 'not-needed';

export type SelectSpecificLoaderVersionProps = Omit<
  VirtualizedVersionSelectProps<ModdedLoaderVersion>,
  'optionContent' | 'optionText'
>;

export const SelectSpecificLoaderVersion = (
  props: SelectSpecificLoaderVersionProps,
) => {
  const [{ t }] = useTranslation();

  const aliasText = (id: string) => {
    switch (id) {
      case LOADER_VERSION_STABLE:
        return t('createInstance.loaderVersionStable');
      case LOADER_VERSION_LATEST:
        return t('createInstance.loaderVersionLatest');
      case LOADER_VERSION_NOT_NEEDED:
        return t('createInstance.loaderVersionNotNeeded');
    }
  };

  const textOf = (version: ModdedLoaderVersion) =>
    aliasText(version.id) ?? version.id;

  return (
    <VirtualizedVersionSelect<ModdedLoaderVersion>
      optionText={textOf}
      optionContent={(version) => (
        <div class='gap-2 inline-flex'>
          {textOf(version)}
          <Show when={version.stable}>
            <Badge variant='default'>
              {t('createInstance.loaderVersionStable')}
            </Badge>
          </Show>
        </div>
      )}
      {...props}
    />
  );
};
