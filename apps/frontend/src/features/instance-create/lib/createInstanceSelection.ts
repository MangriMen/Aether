import type { Accessor } from 'solid-js';

import { createMemo, createSignal } from 'solid-js';

import type { ModLoader } from '@/features/minecraft';

import type { CreateInstanceChoices } from '../model/instanceChoices';

import {
  resolveGameVersion,
  resolveLoader,
  resolveLoaderVersion,
  type LoaderVersionPick,
} from '../model/selection';
import { filterGameVersions } from '../model/versions';

/** What the person asked for, and what that comes to with the versions that exist. */
export const createInstanceSelection = (
  choices: Accessor<CreateInstanceChoices>,
) => {
  const [wantedLoader, setWantedLoader] = createSignal<ModLoader>();
  const [wantedVersion, setWantedVersion] = createSignal<string>();
  const [asksSnapshots, setAsksSnapshots] = createSignal(false);
  const [versionPick, setVersionPick] = createSignal<LoaderVersionPick>();

  const loader = createMemo(() =>
    resolveLoader(
      wantedLoader() ?? choices().defaultLoader?.() ?? 'vanilla',
      choices().loaders(),
    ),
  );

  const isLoading = () => choices().isLoading(loader());
  const hasLoadError = () => choices().hasLoadError(loader());

  const available = createMemo(() => choices().gameVersions(loader()));

  // With nothing but snapshots the list would be empty, and an empty list does not open.
  const hasOnlySnapshots = () =>
    available().length > 0 &&
    !available().some((version) => version.type === 'release');

  const includesSnapshots = () => asksSnapshots() || hasOnlySnapshots();

  const gameVersions = createMemo(() =>
    filterGameVersions(available(), includesSnapshots()),
  );

  // A list that is still loading is empty, which says nothing about the wanted version.
  const gameVersion = createMemo(() =>
    isLoading() || hasLoadError()
      ? { id: undefined }
      : resolveGameVersion(
          wantedVersion(),
          choices().allGameVersions(),
          gameVersions(),
        ),
  );

  const loaderVersions = createMemo(() =>
    choices().loaderVersions(loader(), gameVersion().id),
  );

  const loaderVersion = () =>
    resolveLoaderVersion(
      versionPick(),
      loader(),
      gameVersion().id,
      loaderVersions(),
    );

  return {
    loader,
    gameVersion,
    gameVersions,
    availableVersions: available,
    loaderVersions,
    loaderVersion,
    includesSnapshots,
    hasOnlySnapshots,
    isLoading,
    hasLoadError,
    retry: () => choices().retry(loader()),
    selectLoader: (next: ModLoader) => {
      setWantedLoader(next);
      setVersionPick(undefined);
    },
    selectGameVersion: (version: string) => {
      setWantedVersion(version);
      setVersionPick(undefined);
    },
    selectLoaderVersion: (value: string) => {
      const version = gameVersion().id;

      if (version !== undefined) {
        setVersionPick({ loader: loader(), gameVersion: version, value });
      }
    },
    setIncludesSnapshots: (include: boolean) => {
      setAsksSnapshots(include);

      // Both lists: the choices may default to versions of one loader and offer others.
      const chosen = [...choices().allGameVersions(), ...available()].find(
        (version) => version.id === wantedVersion(),
      );

      // The snapshot leaves the list by the person's own doing: nothing to remember or report.
      if (!include && chosen && chosen.type !== 'release') {
        setWantedVersion(undefined);
      }
    },
  };
};
