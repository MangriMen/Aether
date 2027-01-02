import type { NewInstance } from '@/features/instance';
import type { ModLoader } from '@/features/minecraft';

import { getRequestedLoaderVersion } from './versions';

/** `Fabric 1.21.4`, with a number when an instance already has that name. */
export const defaultInstanceName = (
  loaderName: string,
  gameVersion: string,
  takenNames: ReadonlySet<string>,
) => {
  const base = `${loaderName} ${gameVersion}`;
  let name = base;
  let number = 2;

  while (takenNames.has(name)) {
    name = `${base} (${number++})`;
  }

  return name;
};

export const buildNewInstance = (choice: {
  name: string;
  defaultName: string;
  loader: ModLoader;
  gameVersion: string;
  loaderVersion: string;
  iconPath: string | undefined;
  /** Of the cube that was shown: the instance keeps it. */
  cubeSeed: number;
}): NewInstance => ({
  name: choice.name.trim() || choice.defaultName,
  gameVersion: choice.gameVersion,
  modLoader: choice.loader,
  loaderVersion: getRequestedLoaderVersion(choice.loader, choice.loaderVersion),
  iconPath: choice.iconPath,
  cubeSeed: choice.cubeSeed,
});
