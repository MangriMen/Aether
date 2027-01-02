import { onCleanup, onFlush } from 'solid-js';

import type { ImportInstance } from '@/features/instance';

import { showOptionalFiles } from '@/features/instance-pack';
import { useTranslation } from '@/shared/i18n';

import {
  useImportInstance,
  useListSourceOptionalFiles,
} from '../api/importInstance';
import { useEnsurePluginAccess } from './useEnsurePluginAccess';

type PackSource = Omit<ImportInstance, 'optionalFiles'>;

/**
 * The import of a pack, with what the user has to be asked before it. `onStart` is called once
 * nothing is left to ask.
 */
export const useImportPack = (onStart: () => void) => {
  const [{ t }] = useTranslation();

  const ensurePluginAccess = useEnsurePluginAccess();
  const listOptionalFiles = useListSourceOptionalFiles();
  const importInstance = useImportInstance();

  // Plain: read by an import that waits, where a signal write would be held.
  let isClosed = false;

  onCleanup(() => {
    isClosed = true;
  });

  /** `null` when there is nothing to choose, `undefined` when there is to be no import. */
  const askForOptionalFiles = async (
    source: PackSource,
  ): Promise<ImportInstance['optionalFiles'] | undefined> => {
    // Its own error is shown by the mutation.
    const files = await listOptionalFiles.mutate(source).catch(() => undefined);

    // The list takes a while, and whoever closed the form meanwhile has called the import off.
    if (!files || isClosed) {
      return undefined;
    }

    if (files.length === 0) {
      return null;
    }

    return showOptionalFiles({
      files,
      header: t('instance.optionalFiles.title'),
      description: t('instance.optionalFiles.importDescription'),
      allow: t('createInstance.importSubmit'),
    });
  };

  /** Lasts as long as the import. */
  return async (source: PackSource) => {
    // The importer reads the file or downloads the URL: the plugin needs the folder or the host
    // first, and the user's yes for it. A path typed by hand is asked about just like a picked
    // one; a no, or a failed grant, starts no import.
    if (!(await ensurePluginAccess(source.pluginId, source.path))) {
      return;
    }

    const optionalFiles = await askForOptionalFiles(source);

    if (optionalFiles === undefined) {
      return;
    }

    // `mutate` holds writes queued before it: without onFlush the form closes only once the import ends.
    onFlush(onStart);

    // The mutation shows the error.
    await importInstance.mutate({ ...source, optionalFiles }).catch(() => {});
  };
};
