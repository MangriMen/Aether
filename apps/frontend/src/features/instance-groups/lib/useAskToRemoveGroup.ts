import { askConfirmation } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';

import type { InstanceGroup } from '../model/instanceGroup';

import { useRemoveInstanceGroup } from '../api/instanceGroups';

/**
 * Removes a group, asking first unless it is empty. Resolves to whether it is gone, with the
 * groups read anew by then.
 */
export const useAskToRemoveGroup = () => {
  const [{ t }] = useTranslation();
  const removeGroup = useRemoveInstanceGroup();

  return async ({ id, name, instanceIds }: InstanceGroup): Promise<boolean> => {
    if (
      instanceIds.length > 0 &&
      !(await askConfirmation({
        header: t('home.groups.removeQuestion', { name }),
        description: t('home.groups.removeDescription'),
        allow: t('common.remove'),
        deny: t('common.cancel'),
        destructive: true,
      }))
    ) {
      return false;
    }

    try {
      await removeGroup.mutate(id);
      return true;
    } catch {
      return false;
    }
  };
};
