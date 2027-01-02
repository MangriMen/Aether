import {
  getContentFileDisplayTitle,
  useUnlinkContentSource,
  type ContentFile,
} from '@/features/content';
import { askConfirmation } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';

import { UnlinkPackNote } from '../ui/UnlinkPackNote';

/** Asks before a content file is unlinked from its source: nothing links it back as it was. */
export const useUnlinkSource = () => {
  const [{ t }] = useTranslation();
  const { mutate: unlinkContentSource } = useUnlinkContentSource();

  return async (instanceId: string, content: ContentFile) => {
    // As asked about: the row may show another file by the time of the answer.
    const path = content.contentPath;

    const isConfirmed = await askConfirmation({
      header: t('instance.unlinkSource.title', {
        name: getContentFileDisplayTitle(content),
      }),
      description: t('instance.unlinkSource.description'),
      details: () => <UnlinkPackNote instanceId={instanceId} />,
      allow: t('instance.unlinkSource.confirm'),
      deny: t('common.cancel'),
    });

    if (isConfirmed) {
      void unlinkContentSource({ id: instanceId, path });
    }
  };
};
