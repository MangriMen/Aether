import type {
  ModdedLoaderVersion,
  ModLoader,
  Version,
} from '@/features/minecraft';

export type LoaderChoice = {
  value: ModLoader;
  name: string;
  /** Why it cannot be chosen; the chip stays in place and says this. */
  unavailableReason?: string;
};

/** What the creation form offers. Its owner decides, the form only shows. */
export type CreateInstanceChoices = {
  loaders: () => LoaderChoice[];
  /** Taken until the person chooses a loader; `vanilla` without it. */
  defaultLoader?: () => ModLoader | undefined;
  /** Every game version the form may default to, newest first. */
  allGameVersions: () => Version[];
  /** The game versions a loader can be chosen with, snapshots included. */
  gameVersions: (loader: ModLoader) => Version[];
  loaderVersions: (
    loader: ModLoader,
    gameVersion: string | undefined,
  ) => ModdedLoaderVersion[];
  isLoading: (loader: ModLoader) => boolean;
  hasLoadError: (loader: ModLoader) => boolean;
  retry: (loader: ModLoader) => void;
  /** Says that the loader has no `version`, and `taken` is used instead. */
  missingVersionText: (
    loader: ModLoader,
    version: string,
    taken: string,
  ) => string;
};
