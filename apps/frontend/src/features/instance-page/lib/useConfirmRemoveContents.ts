import type { ContentFile } from '@/features/content';

import { getContentFileDisplayTitle } from '@/features/content';
import { askConfirmation } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';

/** Asks before content files are deleted: the core removes them from the disk for good. */
export const useConfirmRemoveContents = () => {
  const [{ t }] = useTranslation();

  return (files: ContentFile[]) =>
    askConfirmation({
      header:
        files.length === 1
          ? t('instance.removeContentTitle', {
              name: getContentFileDisplayTitle(files[0]!),
            })
          : t('instance.removeContentsTitle', { count: files.length }),
      description: t('instance.removeContentsDescription'),
      allow: t('common.remove'),
      deny: t('common.cancel'),
      destructive: true,
    });
};
