import { Show, type Component } from 'solid-js';

import {
  useEditPluginSettings,
  useIsEditingPluginSettings,
  type Plugin,
  type PluginSettings,
} from '@/features/plugins';

import { usePluginSettingsHandler } from '../lib/usePluginSettingsHandler';
import { PluginCommandApprovalsSection } from './PluginCommandApprovalsSection';
import { PluginLocalHostsSection } from './PluginLocalHostsSection';
import { PluginSettingsForm } from './PluginSettingsForm';

export type PluginSettingsBodyProps = {
  plugin: Plugin;
  /** The answer of the settings query, read under its boundary; `null` when none are saved. */
  settings: PluginSettings | null;
};

/** The plugin's settings once they are there: the form and what the user granted. */
export const PluginSettingsBody: Component<PluginSettingsBodyProps> = (
  props,
) => {
  const editPluginSettings = useEditPluginSettings();

  const pluginId = () => props.plugin.manifest.metadata.id;
  const localHosts = () => props.settings?.localHosts ?? [];
  const commandApprovals = () => props.settings?.commandApprovals ?? [];
  const isEditing = useIsEditingPluginSettings(pluginId);

  const { initialValues, onChangePartial } = usePluginSettingsHandler({
    pluginId,
    pluginSettings: () => props.settings,
    editPluginSettings: () => editPluginSettings.mutate,
  });

  return (
    <>
      <PluginSettingsForm
        runtimeConfig={props.plugin.manifest.runtime}
        initialValues={initialValues}
        onChangePartial={onChangePartial}
        // Each edit sends a whole list, so one made over an unfinished save could send back
        // an entry the user has just removed.
        disabled={isEditing()}
      />
      <Show when={localHosts().length > 0}>
        <PluginLocalHostsSection
          localHosts={localHosts()}
          disabled={isEditing()}
          onRevoke={(localHost) =>
            editPluginSettings.mutate({
              id: pluginId(),
              editSettings: { revokeLocalHosts: [localHost] },
            })
          }
        />
      </Show>
      <Show when={commandApprovals().length > 0}>
        <PluginCommandApprovalsSection
          approvals={commandApprovals()}
          disabled={isEditing()}
          onRevoke={(approval) =>
            editPluginSettings.mutate({
              id: pluginId(),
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
    </>
  );
};
