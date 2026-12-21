import type { ComponentProps } from '@solidjs/web';

import { type Component, omit } from 'solid-js';

import { usePluginSettings, type Plugin } from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import { QueryBoundary, SkeletonList } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { PluginRestartNotice } from './PluginRestartNotice';
import { PluginSettingsBody } from './PluginSettingsBody';

export type PluginSettingsTabProps = ComponentProps<'div'> & {
  plugin: Plugin;
};

export const PluginSettingsTab: Component<PluginSettingsTabProps> = (props) => {
  const others = omit(props, 'plugin', 'class');

  const [{ t }] = useTranslation();

  const pluginSettings = usePluginSettings(
    () => props.plugin.manifest.metadata.id,
  );

  return (
    <div
      class={cn('gap-2 flex grow flex-col overflow-y-auto', props.class)}
      {...others}
    >
      <PluginRestartNotice plugin={props.plugin} />
      <QueryBoundary
        query={pluginSettings}
        fallback={<SkeletonList itemsCount={2} class='h-20 rounded-md' />}
        errorVariant='inline'
        errorMessage={t('common.loadFailed')}
        retryLabel={t('common.retry')}
      >
        {(settings) => (
          <PluginSettingsBody plugin={props.plugin} settings={settings()} />
        )}
      </QueryBoundary>
    </div>
  );
};
