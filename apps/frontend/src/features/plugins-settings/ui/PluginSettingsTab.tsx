import type { ComponentProps } from '@solidjs/web';

import { Show, type Component, omit } from 'solid-js';

import {
  useEditPluginSettings,
  usePluginSettings,
  type Plugin,
} from '@/features/plugins';
import { loadedData } from '@/shared/query';
import { cn } from '@/shared/utils';

import { usePluginSettingsHandler } from '../lib/usePluginSettingsHandler';
import { PluginCommandApprovalsSection } from './PluginCommandApprovalsSection';
import { PluginLocalHostsSection } from './PluginLocalHostsSection';
import { PluginRestartNotice } from './PluginRestartNotice';
import { PluginSettingsForm } from './PluginSettingsForm';

export type PluginSettingsTabProps = ComponentProps<'div'> & {
  plugin: Plugin;
};

export const PluginSettingsTab: Component<PluginSettingsTabProps> = (props) => {
  const others = omit(props, 'plugin', 'class');

  const pluginSettings = usePluginSettings(
    () => props.plugin.manifest.metadata.id,
  );
  const editPluginSettings = useEditPluginSettings();
  const settingsData = () => loadedData(pluginSettings);
  const commandApprovals = () => settingsData()?.commandApprovals ?? [];
  const localHosts = () => settingsData()?.localHosts ?? [];

  const { initialValues, onChangePartial } = usePluginSettingsHandler({
    pluginId: () => props.plugin.manifest.metadata.id,
    pluginSettings: settingsData,
    editPluginSettings: () => editPluginSettings.mutate,
  });

  return (
    <div
      class={cn('gap-2 flex grow flex-col overflow-y-auto', props.class)}
      {...others}
    >
      <PluginRestartNotice plugin={props.plugin} />
      <PluginSettingsForm
        runtimeConfig={props.plugin.manifest.runtime}
        initialValues={initialValues}
        onChangePartial={onChangePartial}
      />
      <Show when={localHosts().length > 0}>
        <PluginLocalHostsSection
          localHosts={localHosts()}
          disabled={editPluginSettings.isPending}
          onRevoke={(localHost) =>
            editPluginSettings.mutate({
              id: props.plugin.manifest.metadata.id,
              editSettings: { revokeLocalHosts: [localHost] },
            })
          }
        />
      </Show>
      <Show when={commandApprovals().length > 0}>
        <PluginCommandApprovalsSection
          approvals={commandApprovals()}
          disabled={editPluginSettings.isPending}
          onRevoke={(approval) =>
            editPluginSettings.mutate({
              id: props.plugin.manifest.metadata.id,
              editSettings: {
                revokeCommandApprovals: [
                  {
                    jarSha256: approval.jarSha256,
                    jvmOptions: approval.jvmOptions,
                  },
                ],
              },
            })
          }
        />
      </Show>
    </div>
  );
};
