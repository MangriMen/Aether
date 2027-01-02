import type { Instance } from '@/features/instance';

import { askConfirmation } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';
import { showToast } from '@/shared/ui-kit';

import {
  useListOptionalFiles,
  useOptionalFilesListing,
  type ListedOptionalFiles,
  type OptionalFilesPurpose,
} from '../api/optionalFiles';
import { useUpdateInstance } from '../api/updateInstance';
import { hasNewFiles, type OptionalFilesChoice } from '../model/optionalFiles';
import { describePluginUpdate } from '../model/waitingGame';
import { showOptionalFiles } from '../ui/showOptionalFiles';
import { useIsGameOn } from './useIsGameOn';

/** What the user agreed to; without a choice they were not asked for one. */
type Agreed = { optionalFiles?: OptionalFilesChoice };

/**
 * Updates of a pack by its plugin, each asked about first. What the user may leave out of the pack
 * is listed before the question, so that there is one question and it names the game to come. It
 * names the instance too: another page may be open by then.
 */
export const useAskedPackUpdate = () => {
  const [{ t }] = useTranslation();
  const isGameOn = useIsGameOn();

  const list = useListOptionalFiles();
  const listingFor = useOptionalFilesListing();
  const update = useUpdateInstance();

  const run = async (
    id: Instance['id'],
    purpose: OptionalFilesPurpose,
    ask: (listed: ListedOptionalFiles) => Promise<Agreed | undefined>,
    isWanted: () => boolean = () => true,
  ) => {
    // The card, a toast and the notice can each start it: one question is enough.
    if (listingFor(id)) {
      return;
    }

    // Both the list and the answer take a while: a launch may have begun meanwhile.
    const canGoOn = () => !isGameOn(id) && isWanted();

    // Its own error is shown by the mutation.
    const listed = await list.mutate({ id, purpose }).catch(() => undefined);

    if (!listed || !canGoOn()) {
      return;
    }

    const agreed = await ask(listed);

    if (agreed && canGoOn()) {
      void update.mutate({ id, ...agreed });
    }
  };

  const askForChoice = async (
    question: Parameters<typeof showOptionalFiles>[0],
  ): Promise<Agreed | undefined> => {
    const optionalFiles = await showOptionalFiles(question);

    return optionalFiles && { optionalFiles };
  };

  /** The choice together with the agreement to the update that applies it. */
  const askForChoiceAndUpdate = (
    { files, newGame }: ListedOptionalFiles,
    header: string | undefined,
    reason: string | undefined,
  ) =>
    askForChoice({
      files,
      header,
      description: `${reason}\n\n${describePluginUpdate(t, newGame)}`,
      allow: t('common.update'),
      destructive: true,
    });

  const askToUpdate = async (
    listed: ListedOptionalFiles,
  ): Promise<Agreed | undefined> => {
    const header = t('instance.updatePackTitle', { name: listed.instanceName });

    if (hasNewFiles(listed.files)) {
      return askForChoiceAndUpdate(
        listed,
        header,
        t('instance.optionalFiles.newDescription'),
      );
    }

    const isAllowed = await askConfirmation({
      header,
      description: describePluginUpdate(t, listed.newGame),
      allow: t('common.update'),
      deny: t('common.cancel'),
      destructive: true,
      hasParagraphs: true,
    });

    return isAllowed ? {} : undefined;
  };

  const askToChoose = async (listed: ListedOptionalFiles) => {
    if (listed.files.length === 0) {
      showToast({ title: () => t('instance.optionalFiles.empty') });

      return;
    }

    return askForChoiceAndUpdate(
      listed,
      t('instance.optionalFiles.titleOf', { name: listed.instanceName }),
      t('instance.optionalFiles.chooseDescription'),
    );
  };

  /** Only a choice not made yet is asked for: the user has agreed to the install itself. */
  const askToResume = async ({
    files,
    instanceName,
  }: ListedOptionalFiles): Promise<Agreed | undefined> => {
    if (!hasNewFiles(files)) {
      return {};
    }

    return askForChoice({
      files,
      header: t('instance.optionalFiles.titleOf', { name: instanceName }),
      // Of an import cut short all are new, though the pack itself has not changed.
      description: t('instance.optionalFiles.importDescription'),
      allow: t('instance.packInterruptedContinue'),
    });
  };

  return {
    /** What the files are being listed for, while they are. */
    listingFor,
    isUpdating: () => update.isPending,
    /** `isWanted` is asked again after each wait. */
    updatePack: (id: Instance['id'], isWanted?: () => boolean) =>
      run(id, 'update', askToUpdate, isWanted),
    /** Goes on with an install of the pack that was cut short. */
    resumePack: (id: Instance['id']) => run(id, 'update', askToResume),
    chooseOptionalFiles: (id: Instance['id'], isWanted?: () => boolean) =>
      run(id, 'choice', askToChoose, isWanted),
  };
};
