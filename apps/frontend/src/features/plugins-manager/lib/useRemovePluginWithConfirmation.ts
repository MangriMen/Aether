import {
  getPluginLabel,
  useRemovePlugin,
  type Plugin,
} from '@/features/plugins';
import { askConfirmation } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';

/** Asks before a plugin is removed: its settings and the access given to it go with it. */
export const useRemovePluginWithConfirmation = () => {
  const [{ t }] = useTranslation();
  const removePlugin = useRemovePlugin();

  return async (plugin: Plugin) => {
    // Read before asking: a refetch writes the list in place, so `plugin` may be another one
    // by the time of the answer.
    const { id, name } = plugin.manifest.metadata;

    const confirmed = await askConfirmation({
      header: t('plugins.removeTitle', { name: getPluginLabel(id, name) }),
      description: t('plugins.removeDescription'),
      allow: t('common.remove'),
      deny: t('common.cancel'),
      destructive: true,
    });

    if (confirmed) {
      void removePlugin.mutate(id);
    }
  };
};
