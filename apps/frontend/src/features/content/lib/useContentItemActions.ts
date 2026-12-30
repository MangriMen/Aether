import { createMemo, type Accessor } from 'solid-js';

import { useContentContext } from '../model/contentContext';
import { type ContentItem } from '../model/contentItem';
import { ContentType } from '../model/contentType';
import { useCheckedInstall } from './useCheckedInstall';
import { useContentMisfit } from './useContentMisfit';
import { useInstallContentDialog } from './useInstallContentDialog';

export const useContentItemActions = (
  item: Accessor<ContentItem | undefined>,
) => {
  const [context, actions] = useContentContext();

  const { open: openInstallDialog, isPrefetching } = useInstallContentDialog();
  const { installChecked, isChecking } = useCheckedInstall();
  const misfit = useContentMisfit(item);

  const isInstalled = createMemo(() =>
    actions.isInstalled(item()?.id, context.instanceId),
  );

  const isInstalling = createMemo(() =>
    actions.isInstalling(item()?.id, context.instanceId),
  );

  const requestInstall = async () => {
    const currentItem = item();

    if (isInstalling() || isPrefetching() || !currentItem) {
      return;
    }

    const isSpecificInstancePage = context.instanceId;
    const isModpack = currentItem.contentType === ContentType.Modpack;

    if (isSpecificInstancePage || isModpack) {
      await installChecked(currentItem, undefined, () =>
        actions.installContent(currentItem),
      );
    } else {
      await openInstallDialog(currentItem);
    }
  };

  return {
    isInstalled,
    isInstalling,
    /** Asking the provider what fits, before an install or the dialog of one. */
    isPrefetching: () => isPrefetching() || isChecking(),
    // Nothing is left to warn about once it is there, or on its way.
    misfit: () => (isInstalled() || isInstalling() ? undefined : misfit()),
    requestInstall,
  };
};
