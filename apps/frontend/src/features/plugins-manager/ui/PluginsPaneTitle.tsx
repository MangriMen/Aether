import type { ComponentProps } from '@solidjs/web';

import { type Component, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import { AddPluginIconButton } from './AddPluginIconButton';
import { InstallFromPluginPackageButton } from './InstallFromPluginPackageButton';
import { OpenPluginsFolderButton } from './OpenPluginsFolderButton';
import { SyncPluginsButton } from './SyncPluginsButton';

export type PluginsPaneTitleProps = ComponentProps<'div'> & {
  onPluginAddClick: () => void;
};

export const PluginsPaneTitle: Component<PluginsPaneTitleProps> = (props) => {
  const others = omit(props, 'onPluginAddClick', 'class');

  const [{ t }] = useTranslation();

  return (
    <div
      class={cn('pt-0.5 flex items-center justify-between', props.class)}
      {...others}
    >
      <h2>{t('plugins.title')}</h2>
      <div class='gap-2 flex'>
        <AddPluginIconButton onClick={props.onPluginAddClick} />
        <InstallFromPluginPackageButton />
        <OpenPluginsFolderButton />
        <SyncPluginsButton />
      </div>
    </div>
  );
};
