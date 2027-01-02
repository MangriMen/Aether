import { createSignal, type Accessor } from 'solid-js';

import type { ContentVersion } from '@/features/content';
import type { Instance, PackUpdate } from '@/features/instance';

import {
  useAskedPackUpdate,
  useUpdateInstance,
} from '@/features/instance-pack';
import { askConfirmation } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';

import {
  describeInstall,
  describeUpdate,
  getListedGameChange,
  isDowngrade,
} from '../model/packUpdateTexts';

/** Installing a version of the pack an instance was made from: each is asked about first. */
export const usePackInstall = (pack: {
  instance: Accessor<Instance>;
  installedId: Accessor<string>;
  /** What the check for an update answered, while there is an answer. */
  found: Accessor<PackUpdate | undefined>;
  findVersion: (id: string) => ContentVersion | undefined;
  /** A game or an install runs: nothing can be installed over it. */
  isBlocked: Accessor<boolean>;
}) => {
  const [{ t }] = useTranslation();

  const { mutate: updateInstance } = useUpdateInstance();
  const askedUpdate = useAskedPackUpdate();
  const [isChoosingVersion, setIsChoosingVersion] = createSignal(false);

  const canInstall = () => !pack.isBlocked();

  /** Installs the version, `undefined` for one the update picks, once the user agrees. */
  const installOnceAllowed = async (
    version: string | undefined,
    question: Parameters<typeof askConfirmation>[0],
  ) => {
    const id = pack.instance().id;
    const allowed = await askConfirmation({
      ...question,
      deny: t('common.cancel'),
      destructive: true,
      hasParagraphs: true,
    });

    // A game or an install may have started while the question was open.
    if (!allowed || !canInstall()) {
      return;
    }

    setIsChoosingVersion(false);
    void updateInstance({ id, version });
  };

  const reinstallQuestion = () => ({
    header: t('instance.instanceSettings.reinstallTitle'),
    description: describeInstall(t),
    allow: t('instance.instanceSettings.reinstall'),
  });

  const handleUpdate = () => {
    const found = pack.found();

    if (found?.status === 'unknown') {
      void askedUpdate.updatePack(pack.instance().id, canInstall);

      return;
    }

    void installOnceAllowed(
      // The very version the question is about, not whatever is newest by the answer.
      found?.versionId,
      found?.status === 'up_to_date'
        ? reinstallQuestion()
        : {
            header: t('instance.instanceSettings.updateTitle'),
            description: describeUpdate(
              t,
              pack.instance(),
              found,
              pack.findVersion,
            ),
            allow: t('common.update'),
          },
    );
  };

  const handleChoose = (version: ContentVersion) => {
    if (version.id === pack.installedId()) {
      void installOnceAllowed(version.id, reinstallQuestion());

      return;
    }

    void installOnceAllowed(version.id, {
      header: t('instance.instanceSettings.installVersionTitle', {
        version: version.versionNumber,
      }),
      description: describeInstall(
        t,
        getListedGameChange(pack.instance(), version),
        isDowngrade(
          pack.instance(),
          version,
          pack.findVersion(pack.installedId()),
        ),
      ),
      allow: t('common.install'),
    });
  };

  return {
    isChoosingVersion,
    setIsChoosingVersion,
    /** What the plugin that updates the pack is asked about it for, while it is. */
    listingFor: () => askedUpdate.listingFor(pack.instance().id),
    handleUpdate,
    handleChoose,
    handleChooseOptionalFiles: () =>
      void askedUpdate.chooseOptionalFiles(pack.instance().id, canInstall),
  };
};
