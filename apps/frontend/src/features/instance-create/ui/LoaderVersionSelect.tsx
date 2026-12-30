import type { Component } from 'solid-js';

import { createMemo } from 'solid-js';

import type { ModdedLoaderVersion, ModLoader } from '@/features/minecraft';

import {
  loaderVersionOptions,
  shownLoaderVersion,
} from '../model/loaderVersionOptions';
import { SelectSpecificLoaderVersion } from './SelectSpecificLoaderVersion';

export type LoaderVersionSelectProps = {
  loader: ModLoader;
  /** The loader versions of the selected loader and game version. */
  versions: ModdedLoaderVersion[];
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
};

/** One list: the stable one, the latest one, then every version by number. */
export const LoaderVersionSelect: Component<LoaderVersionSelectProps> = (
  props,
) => {
  const options = createMemo(() =>
    loaderVersionOptions(props.loader, props.versions),
  );

  const shown = () =>
    shownLoaderVersion(props.loader, props.versions, props.value);

  return (
    <SelectSpecificLoaderVersion
      options={options()}
      value={options().find((version) => version.id === shown()) ?? null}
      disabled={props.disabled || props.loader === 'vanilla'}
      onChange={(version) => {
        if (version) {
          props.onChange(version.id);
        }
      }}
    />
  );
};
