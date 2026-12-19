import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { open } from '@tauri-apps/plugin-dialog';
import IconMdiFileImport from '~icons/mdi/file-import';

import { useImportPlugins } from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';

export type InstallFromPluginPackageButtonProps = ComponentProps<'div'>;

export const InstallFromPluginPackageButton: Component<
  InstallFromPluginPackageButtonProps
> = (props) => {
  const [{ t }] = useTranslation();

  const importPlugin = useImportPlugins();

  const handleSelectPackage = async () => {
    const path = await open({
      title: t('plugins.importTitle'),
      filters: [
        { name: t('plugins.packageFilter') ?? '', extensions: ['zip'] },
      ],
      multiple: true,
    });

    if (!path) {
      return;
    }

    try {
      await importPlugin.mutateAsync(path);
    } catch {
      // useImportPlugins reports the failure to the user
    }
  };

  return (
    <CombinedTooltip
      label={t('plugins.importFromPackage')}
      as={IconButton}
      variant='secondary'
      icon={IconMdiFileImport}
      onClick={handleSelectPackage}
      {...props}
    />
  );
};
