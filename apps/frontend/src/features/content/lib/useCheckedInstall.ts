import { createSignal, snapshot } from 'solid-js';

import { isUnsupportedOperationError } from '@/features/errors';
import { useInstance } from '@/features/instance';
import { showDialog, useGlobalDialog } from '@/shared/dialogs';
import { createIsDisposed } from '@/shared/utils';

import { useFetchCompatibility } from '../api/contentQueries';
import { useContentContext } from '../model/contentContext';
import { findMisfit, type ContentFitFacts } from '../model/contentFit';
import {
  isBuiltInProvider,
  type ContentItem,
  type ContentVersion,
} from '../model/contentItem';
import { ContentType } from '../model/contentType';
import { UnsuitableContentDialog } from '../ui/UnsuitableContentDialog';

const DIALOG_ID = 'unsuitableContent';

export type AskedVersion = Pick<ContentVersion, 'id' | 'contentId'> &
  ContentFitFacts;

/**
 * An install from the page of an instance, asking the provider first: content
 * that does not fit is installed only after the user has seen why.
 */
export const useCheckedInstall = () => {
  const [context, actions] = useContentContext();
  const instance = useInstance(() => context.instanceId);
  const fetchCompatibility = useFetchCompatibility();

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
    const obviousMisfit = () =>
      findMisfit(content.contentType, asked ?? content, target);

    let isCompatible: boolean;

    try {
      const result = await fetchCompatibility([instanceId], {
        providerId: provider,
        contentItem: content,
        versionId: asked?.id ?? null,
      });

      isCompatible = result[instanceId]?.isCompatible !== false;

      // A plugin may answer for the whole project; the lists of a version are exact.
      if (asked && !isBuiltInProvider(provider) && obviousMisfit()) {
        isCompatible = false;
      }
    } catch (err) {
      // A provider that cannot tell installs as asked. Otherwise the lists at hand decide.
      isCompatible = isUnsupportedOperationError(err) || !obviousMisfit();
    } finally {
      inCheck = false;
      setIsChecking(false);
    }

    if (isCompatible) {
      installHere(asked?.id);

      return;
    }

    // A second check that ends later must not change the open dialog under the cursor.
    if (
      isLeft() ||
      context.instanceId !== instanceId ||
      dialogs.dialogs[DIALOG_ID]?.open
    ) {
      return;
    }

    showDialog(DIALOG_ID, UnsuitableContentDialog, {
      item: content,
      version: asked,
      instance: {
        name: target.name,
        gameVersion: target.gameVersion,
        loader: target.loader,
      },
      providerId: provider,
      filters: context.filters && snapshot(context.filters),
      onInstall: installHere,
    });
  };

  return { installChecked, isChecking };
};
