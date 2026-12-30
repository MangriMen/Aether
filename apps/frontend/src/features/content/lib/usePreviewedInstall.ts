import { useGlobalDialog } from '@/shared/dialogs';
import { createIsDisposed } from '@/shared/utils';

import type { ContentItem, ProviderId } from '../model/contentItem';

import { useFetchInstallPreview } from '../api/installPreviewQueries';
import { getPreviewPayload } from '../model/getPreviewPayload';
import { hasProblems } from '../model/installPreview';
import {
  INSTALL_PREVIEW_DIALOG,
  showInstallPreview,
} from '../ui/showInstallPreview';
import { rememberFocus } from './rememberFocus';

type PreviewedInstallTarget = {
  item: Pick<ContentItem, 'id' | 'name' | 'contentType'>;
  contentVersion: string | undefined;
  providerId: ProviderId;
  instanceId: string;
  instance: Parameters<typeof getPreviewPayload>[0]['instance'] & {
    name: string;
  };
};

/**
 * An install on one press, into a chosen instance: at once where all it needs is found, after a
 * word about it where something is not.
 */
export const usePreviewedInstall = () => {
  const fetchPreview = useFetchInstallPreview();
  const [dialogs] = useGlobalDialog();
  const isLeft = createIsDisposed();

  /**
   * Asks at once, so that other checks of the same press run beside it. What it gives back
   * installs, or `undefined` where there is nothing to ask and the install can go straight on.
   */
  return (target: PreviewedInstallTarget) => {
    const payload = getPreviewPayload(target);

    if (!payload) {
      return undefined;
    }

    const returnFocus = rememberFocus();
    const asked = fetchPreview(payload);
    // Copies: they outlive the press, in a dialog outside the page.
    const about = {
      name: target.item.name,
      instanceName: target.instance.name,
      providerId: { ...target.providerId },
    };

    return async (install: () => void) => {
      const preview = await asked;

      // A user who has left is not interrupted: what they pressed is done.
      if (!preview || !hasProblems(preview) || isLeft()) {
        install();

        return;
      }

      // One question at a time: the open one is answered first, this press can be made again.
      if (!dialogs.dialogs[INSTALL_PREVIEW_DIALOG]?.open) {
        showInstallPreview({
          ...about,
          instanceId: target.instanceId,
          preview,
          onInstall: install,
          onCloseAutoFocus: returnFocus,
        });
      }
    };
  };
};
