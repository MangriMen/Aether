import { createMemo, createSignal, type Accessor } from 'solid-js';

import { useInstances } from '@/features/instance';
import { MOD_LOADER_NAMES } from '@/features/minecraft';
import { useTranslation } from '@/shared/i18n';

import type { createInstanceSelection } from './createInstanceSelection';

import { defaultInstanceName } from '../model/newInstance';

/** What the instance will be called, typed or not, and the line under that name. */
export const createInstanceName = (
  typed: Accessor<string>,
  selection: ReturnType<typeof createInstanceSelection>,
) => {
  const [{ t }] = useTranslation();
  const instances = useInstances();

  const takenNames = createMemo(
    () => new Set(instances.data()?.map((instance) => instance.name.trim())),
  );

  const loaderName = () => {
    const loader = selection.loader();

    return loader === 'vanilla' ? 'Minecraft' : MOD_LOADER_NAMES[loader];
  };

  // While an instance is being made it takes the default name itself, and the form, still on the
  // screen, must not move on to the next one. A plain flag: a signal written before the creation
  // would be held until it ends. The signal only makes the name be worked out anew.
  let isHeld = false;
  const [releases, setReleases] = createSignal(0);

  const defaultName = createMemo<string>((previous) => {
    releases();

    const version = selection.gameVersion().id;
    const next = version
      ? defaultInstanceName(loaderName(), version, takenNames())
      : '';

    return isHeld && previous !== undefined ? previous : next;
  });

  return {
    defaultName,
    hold: () => {
      isHeld = true;
    },
    release: () => {
      isHeld = false;
      setReleases((count) => count + 1);
    },
    shownName: () => typed() || defaultName(),
    subtitle: () =>
      typed()
        ? `${loaderName()} ${selection.gameVersion().id ?? ''}`
        : (t('createInstance.renameLater') ?? ''),
  };
};
