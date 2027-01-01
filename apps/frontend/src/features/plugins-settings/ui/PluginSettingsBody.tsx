import { createMemo, Show, type Component } from 'solid-js';

import {
  useEditPluginSettings,
  useIsEditingPluginSettings,
  type Plugin,
  type PluginSettingsView,
} from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';

import { usePluginSettingsHandler } from '../lib/usePluginSettingsHandler';
import { getHiddenAccess, hasUnagreedAccess } from '../model/unagreedAccess';
import { PluginCommandApprovalsSection } from './PluginCommandApprovalsSection';
import { PluginLocalHostsSection } from './PluginLocalHostsSection';
import { PluginSettingsForm } from './PluginSettingsForm';

export type PluginSettingsBodyProps = {
  plugin: Plugin;
  /** The answer of the settings query, read under its boundary. */
  view: PluginSettingsView;
  /** Takes the focus from a section that has gone. */
  returnFocusTo: () => HTMLElement | undefined;
};

/** The plugin's settings once they are there: the form and what the user granted. */
export const PluginSettingsBody: Component<PluginSettingsBodyProps> = (
  props,
) => {
  const [{ t }] = useTranslation();
  const editPluginSettings = useEditPluginSettings();

  const pluginId = () => props.plugin.manifest.metadata.id;
  const hidden = createMemo(() => getHiddenAccess(props.view));
  const localHosts = () => props.view.settings?.localHosts ?? [];
  const commandApprovals = () => props.view.settings?.commandApprovals ?? [];
  const isEditing = useIsEditingPluginSettings(pluginId);

  const { initialValues, onChangePartial } = usePluginSettingsHandler({
    pluginId,
    pluginSettings: () => props.view.settings,
    editPluginSettings: () => editPluginSettings.mutate,
  });

  return (
    <>
      <Show
        when={hasUnagreedAccess(
          props.view,
          props.plugin.manifest.runtime.allowedHosts ?? [],
        )}
      >
        <span class='text-sm text-warning-soft-foreground'>
          {t('pluginSettings.unagreed.hint')}
        </span>
      </Show>
      <PluginSettingsForm
        runtimeConfig={props.plugin.manifest.runtime}
        view={props.view}
        initialValues={initialValues}
        onChangePartial={onChangePartial}
        // Each edit sends a whole list, so one made over an unfinished save could send back
        // an entry the user has just removed.
        disabled={isEditing()}
      />
      <Show when={localHosts().length > 0 || hidden().localHosts.length > 0}>
        <PluginLocalHostsSection
          localHosts={localHosts()}
          unagreed={props.view.unagreed.localHosts}
          withheld={hidden().localHosts}
          disabled={isEditing()}
          onRevoke={(localHost) =>
            editPluginSettings.mutate({
              id: pluginId(),
              editSettings: { revokeLocalHosts: [localHost] },
            })
          }
        />
      </Show>
      <Show
        when={
          commandApprovals().length > 0 || hidden().commandApprovals.length > 0
        }
      >
        <PluginCommandApprovalsSection
          approvals={commandApprovals()}
          unagreed={props.view.unagreed.commandApprovals}
          withheld={hidden().commandApprovals}
          disabled={isEditing()}
          returnFocusTo={props.returnFocusTo}
          onRevoke={(approval) =>
            editPluginSettings.mutate({
              id: pluginId(),
              editSettings: {
                revokeCommandApprovals: [approval.commandSha256],
              },
            })
          }
        />
      </Show>
    </>
  );
};
