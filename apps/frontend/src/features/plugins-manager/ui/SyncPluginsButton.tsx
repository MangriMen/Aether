import type { Component } from 'solid-js';

import IconMdiReload from '~icons/mdi/reload';

import type { KobalteDomProps } from '@/shared/ui-kit';

import { useSyncPlugins } from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';

export type SyncPluginsButtonProps = KobalteDomProps<'button'>;

export const SyncPluginsButton: Component<SyncPluginsButtonProps> = (props) => {
  const [{ t }] = useTranslation();

  const syncPlugins = useSyncPlugins();

  const handleRefreshPlugins = async () => {
    try {
      await syncPlugins.mutate();
    } catch (error) {
      logError('Failed to sync plugins:', error);
    }
  };

  return (
    <CombinedTooltip
      label={t('common.refresh')}
      as={IconButton}
      variant='secondary'
      icon={IconMdiReload}
      onClick={handleRefreshPlugins}
      {...props}
    />
  );
};
