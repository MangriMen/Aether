import type { ComponentProps } from '@solidjs/web';

import { createMemo, Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import type { Plugin } from '../model/plugin';

import { useUpdatesData } from '../api/pluginUpdateQueries';

export type PluginUpdateBadgeProps = ComponentProps<'span'> & {
  plugin: Plugin;
};

/**
 * Text-only badge indicating an update is available for a plugin.
 * Reads cached update data only — does NOT trigger a network request.
 */
export const PluginUpdateBadge: Component<PluginUpdateBadgeProps> = (props) => {
  const [{ t }] = useTranslation();

  const pluginId = () => props.plugin.manifest.metadata.id;
  const updates = useUpdatesData(pluginId);

  const hasUpdate = createMemo(() => updates()?.hasUpdate ?? false);

  return (
    <Show when={hasUpdate()}>
      <span
        class={cn(
          'text-xs font-medium text-warning-soft-foreground',
          props.class,
        )}
      >
        {t('plugins.updateAvailable')}
      </span>
    </Show>
  );
};
