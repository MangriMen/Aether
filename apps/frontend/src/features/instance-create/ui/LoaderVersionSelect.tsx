import type { Component } from 'solid-js';

import { createMemo } from 'solid-js';

import type { ModdedLoaderVersion, ModLoader } from '@/features/minecraft';

import {
  LOADER_VERSION_LATEST,
  LOADER_VERSION_STABLE,
} from '../model/selection';
import {
  LOADER_VERSION_NOT_NEEDED,
  SelectSpecificLoaderVersion,
} from './SelectSpecificLoaderVersion';

export type LoaderVersionSelectProps = {
  loader: ModLoader;
  /** The loader versions of the selected loader and game version. */
  versions: ModdedLoaderVersion[];
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
};

const alias = (id: string): ModdedLoaderVersion => ({
  id,
  url: '',
  stable: false,
});

/** One list: the stable one, the latest one, then every version by number. */
export const LoaderVersionSelect: Component<LoaderVersionSelectProps> = (
  props,
) => {
  const isVanilla = () => props.loader === 'vanilla';

  // An empty list says nothing yet: the manifest or the game version is not there.
  const isStableMissing = () =>
    props.versions.length > 0 &&
    !props.versions.some((version) => version.stable);

  const options = createMemo(() =>
    isVanilla()
      ? [alias(LOADER_VERSION_NOT_NEEDED)]
      : [
          ...(isStableMissing() ? [] : [alias(LOADER_VERSION_STABLE)]),
          alias(LOADER_VERSION_LATEST),
          ...props.versions,
        ],
  );

  // Shown, not stored: a request for the stable one ends up at the latest anyway.
  const shown = () => {
    if (isVanilla()) {
      return LOADER_VERSION_NOT_NEEDED;
    }

    return isStableMissing() && props.value === LOADER_VERSION_STABLE
      ? LOADER_VERSION_LATEST
      : props.value;
  };

  return (
    <SelectSpecificLoaderVersion
      options={options()}
      value={options().find((version) => version.id === shown()) ?? null}
      disabled={props.disabled || isVanilla()}
      onChange={(version) => {
        if (version) {
          props.onChange(version.id);
        }
      }}
    />
  );
};
