import { createSignal, snapshot } from 'solid-js';

import { useInstance } from '@/features/instance';
import { useGlobalDialog } from '@/shared/dialogs';
import { createIsDisposed } from '@/shared/utils';

import { useFetchCompatibility } from '../api/contentQueries';
import { useContentContext } from '../model/contentContext';
import {
  fitsInstance,
  type AskedVersion,
  type FitCheck,
} from '../model/contentFit';
import { type ContentItem, type ContentVersion } from '../model/contentItem';
import { ContentType } from '../model/contentType';
import {
  showUnsuitableContent,
  UNSUITABLE_CONTENT_DIALOG,
} from '../ui/showUnsuitableContent';
import { rememberFocus } from './rememberFocus';
import { usePreviewedInstall } from './usePreviewedInstall';

/**
 * An install from the page of an instance, asking the provider first: content
 * that does not fit is installed only after the user has seen why.
 */
export const useCheckedInstall = () => {
  const [context, actions] = useContentContext();
  const instance = useInstance(() => context.instanceId);
  const fetchCompatibility = useFetchCompatibility();
  const previewInstall = usePreviewedInstall();

  const [dialogs] = useGlobalDialog();
  const [isChecking, setIsChecking] = createSignal(false);
  // Beside the signal: a second press in the same tick does not see it yet.
  let inCheck = false;

  // The check takes a while: a user who has left by then is not interrupted by a dialog.
  const isLeft = createIsDisposed();

  const installChecked = async (
    item: ContentItem,
    /** `undefined` for the item as a whole: the provider picks the version. */
    version: AskedVersion | undefined,
    /** The install as it is where there is nothing to check. */
    install: () => void,
  ) => {
    const instanceId = context.instanceId;
    const providerId = context.providerId;
    const target = instance.data();

    // Nothing to judge by, or a modpack, which makes its own instance.
    if (
      !instanceId ||
      !providerId ||
      !target ||
      item.contentType === ContentType.Modpack
    ) {
      install();

      return;
    }

    if (inCheck) {
      return;
    }

    const returnFocus = rememberFocus();
    inCheck = true;
    setIsChecking(true);

    // Copies: they outlive the press, in a command and in a dialog outside the page.
    const provider = { ...providerId };
    const content = snapshot(item);
    const asked = version && snapshot(version);
    const installHere = (versionId?: ContentVersion['id']) =>
      // By name: the page may show another instance or provider by now.
      actions.installContent(
        {
          id: asked?.contentId ?? content.id,
          contentType: content.contentType,
          name: content.name,
        },
        instanceId,
        versionId,
        provider,
      );
    let check: FitCheck;
    let isFit: boolean;

    // Beside the check, so that the two cost one wait.
    const previewed = previewInstall({
      item: {
        id: asked?.contentId ?? content.id,
        name: content.name,
        contentType: content.contentType,
      },
      contentVersion: asked?.id,
      providerId: provider,
      instanceId,
      instance: target,
    });

    try {
      try {
        const result = await fetchCompatibility([instanceId], {
          providerId: provider,
          contentItem: content,
          versionId: asked?.id ?? null,
        });

        check = { answer: result[instanceId] };
      } catch (err) {
        check = { answer: undefined, error: err };
      }

      isFit = fitsInstance({
        content,
        version: asked,
        target,
        providerId: provider,
        check,
      });

      if (isFit) {
        const install = () => installHere(asked?.id);

        await (previewed ? previewed(install) : install());

        return;
      }
    } finally {
      inCheck = false;
      setIsChecking(false);
    }

    // A second check that ends later must not change the open dialog under the cursor.
    if (
      isLeft() ||
      context.instanceId !== instanceId ||
      dialogs.dialogs[UNSUITABLE_CONTENT_DIALOG]?.open
    ) {
      return;
    }

    showUnsuitableContent({
      item: content,
      version: asked,
      instance: target,
      instanceId,
      providerId: provider,
      filters: context.filters && snapshot(context.filters),
      onInstall: installHere,
      onCloseAutoFocus: returnFocus,
    });
  };

  return { installChecked, isChecking };
};
