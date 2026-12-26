import type { ComponentProps } from '@solidjs/web';

import { open } from '@tauri-apps/plugin-dialog';
import IconMdiFileImport from '~icons/mdi/file-import';
import { createSignal, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';

import { PluginImportDialog } from './PluginImportDialog';

export type InstallFromPluginPackageButtonProps = ComponentProps<'div'>;

export const InstallFromPluginPackageButton: Component<
  InstallFromPluginPackageButtonProps
> = (props) => {
  const [{ t }] = useTranslation();

  const [path, setPath] = createSignal<string | null>(null);

  const handleSelectPackage = async () => {
    const selected = await open({
      title: t('plugins.importTitle'),
      filters: [
        { name: t('plugins.packageFilter') ?? '', extensions: ['zip'] },
      ],
      multiple: false,
    });

    if (selected) {
      setPath(selected);
    }
  };

  return (
    <>
      <CombinedTooltip
        label={t('plugins.importFromPackage')}
        as={IconButton}
        variant='secondary'
        icon={IconMdiFileImport}
        onClick={handleSelectPackage}
        {...props}
      />
      <PluginImportDialog path={path()} onClose={() => setPath(null)} />
    </>
  );
};
