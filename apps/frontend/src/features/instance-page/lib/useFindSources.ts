import { createMemo, type Accessor } from 'solid-js';

import { isLocalContentFile, type ContentFile } from '@/features/content';
import { isInstallRunning, useInstance } from '@/features/instance';
import { useSourceSearch } from '@/features/progress';
import { showDialog } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';

import { LinkSourcesDialog } from '../ui/LinkSourcesDialog';
import { createNeighbourFocus } from './createNeighbourFocus';

// Each has its own id: shown under the id of one still closing, it would go on with its search.
let dialogCounter = 0;

/** The search for the source of those of `files` that have none. */
export const useFindSources = (
  instanceId: Accessor<string>,
  files: Accessor<ContentFile[]>,
) => {
  const [{ t }] = useTranslation();
  const instance = useInstance(instanceId);

  const contentPaths = createMemo(() =>
    files()
      .filter(isLocalContentFile)
      .map((file) => file.contentPath),
  );

  // Goes on without its dialog after the page was left: a second one would take its bar for its own.
  const ongoing = useSourceSearch(instanceId);

  const blockedReason = () => {
    const stage = instance.data()?.installStage;

    if (stage && isInstallRunning(stage)) {
      return t('instance.linkSources.busy');
    }

    return ongoing() && t('instance.linkSources.searching');
  };

  return {
    hasFiles: () => contentPaths().length > 0,
    /** Why it cannot be started now. */
    blockedReason,
    open: () => {
      if (!blockedReason()) {
        // As asked about: the list may change while the dialog is open.
        showDialog(`linkSources-${++dialogCounter}`, LinkSourcesDialog, {
          instanceId: instanceId(),
          contentPaths: contentPaths(),
          onCloseAutoFocus: createNeighbourFocus(),
        });
      }
    },
  };
};
