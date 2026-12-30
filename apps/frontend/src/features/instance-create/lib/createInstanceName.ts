import { createMemo, type Accessor } from 'solid-js';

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

  const defaultName = () => {
    const version = selection.gameVersion().id;

    return version
      ? defaultInstanceName(loaderName(), version, takenNames())
      : '';
  };

  return {
    defaultName,
    shownName: () => typed() || defaultName(),
    subtitle: () =>
      typed()
        ? `${loaderName()} ${selection.gameVersion().id ?? ''}`
        : (t('createInstance.renameLater') ?? ''),
  };
};
