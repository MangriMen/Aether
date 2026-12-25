import type { Component } from 'solid-js';

import IconMdiReload from '~icons/mdi/reload';

import type { KobalteDomProps } from '@/shared/ui-kit';

import { useIsSyncingPlugins, useSyncPlugins } from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';

export type SyncPluginsButtonProps = KobalteDomProps<'button'>;

export const SyncPluginsButton: Component<SyncPluginsButtonProps> = (props) => {
  const [{ t }] = useTranslation();

  const syncPlugins = useSyncPlugins();
  const isSyncing = useIsSyncingPlugins();

  const handleRefreshPlugins = () => {
    void syncPlugins.mutate();
  };

  return (
    <CombinedTooltip
      label={t('common.refresh')}
      as={IconButton}
      variant='secondary'
      icon={IconMdiReload}
      onClick={handleRefreshPlugins}
      loading={isSyncing()}
      {...props}
    />
  );
};
