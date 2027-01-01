import type { ContentFile } from '@/features/content';

import { getContentFileDisplayTitle } from '@/features/content';
import { askConfirmation } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';

import { RemovalDependents } from '../ui/RemovalDependents';
import { RemovalWhileRunning } from '../ui/RemovalWhileRunning';

/**
 * Asks before content files are deleted: the core removes them from the disk for good. The
 * question is on screen at once, and tells what needs the files when that is found out.
 * Resolves with `undefined` on a "no", and otherwise with what the user chose to disable too.
 */
export const useConfirmRemoveContents = () => {
  const [{ t }] = useTranslation();

  return async (instanceId: string, files: ContentFile[]) => {
    // As asked about: the selection may change while the question is open.
    const contentPaths = files.map((file) => file.contentPath);
    const isRemovingOnlyDisabled = files.every((file) => file.disabled);
    let disable: string[] = [];

    const isConfirmed = await askConfirmation({
      header:
        files.length === 1
          ? t('instance.removeContentTitle', {
              name: getContentFileDisplayTitle(files[0]!),
            })
          : t('instance.removeContentsTitle', { count: files.length }),
      description: t('instance.removeContentsDescription'),
      details: () => (
        <>
          <RemovalWhileRunning instanceId={instanceId} />
          <RemovalDependents
            instanceId={instanceId}
            contentPaths={contentPaths}
            isRemovingOnlyDisabled={isRemovingOnlyDisabled}
            onDisableChange={(paths) => {
              disable = paths;
            }}
          />
        </>
      ),
      allow: t('common.remove'),
      deny: t('common.cancel'),
      destructive: true,
    });

    return isConfirmed
      ? { disable: disable.length > 0 ? disable : undefined }
      : undefined;
  };
};
