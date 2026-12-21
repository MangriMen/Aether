import type { Component } from 'solid-js';

import IconMdiFolder from '~icons/mdi/folder';

import type { KobalteDomProps } from '@/shared/ui-kit';

import { useOpenPluginFolder } from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';

export type OpenPluginsFolderButtonProps = KobalteDomProps<'button'>;

export const OpenPluginsFolderButton: Component<
  OpenPluginsFolderButtonProps
> = (props) => {
  const [{ t }] = useTranslation();

  const openPluginsFolder = useOpenPluginFolder();

  const handleOpenPluginsFolder = async () => {
    try {
      await openPluginsFolder.mutate();
    } catch (error) {
      logError('Failed to open the plugins folder:', error);
    }
  };

  return (
    <CombinedTooltip
      label={t('plugins.openPluginsFolder')}
      as={IconButton}
      variant='secondary'
      icon={IconMdiFolder}
      onClick={handleOpenPluginsFolder}
      {...props}
    />
  );
};
