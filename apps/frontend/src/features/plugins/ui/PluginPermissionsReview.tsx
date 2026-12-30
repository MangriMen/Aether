import { Show, type Component } from 'solid-js';

import type { PluginPermissionsPreviewDto } from '@/platform/bindings/plugin';

import { useTranslation } from '@/shared/i18n';
import { DialogDisclosure } from '@/shared/ui-kit';

import { getSettingsAccess } from '../model/pluginAccess';
import { PluginAccessList } from './PluginAccessList';
import { PluginPermissionSections } from './PluginPermissionSections';
import { PluginUpdateDiffView } from './PluginUpdateDiffView';

/**
 * All an installed plugin may do once it is enabled. What the user has agreed to before is told
 * apart from what is new to them.
 */
export const PluginPermissionsReview: Component<{
  preview: PluginPermissionsPreviewDto;
}> = (props) => {
  const [{ t }] = useTranslation();

  const access = () => getSettingsAccess(props.preview.settings, t);

  const sections = () => (
    <PluginPermissionSections
      manifest={props.preview.manifest}
      capabilities={props.preview.capabilities}
    />
  );

  return (
    <>
      <Show when={props.preview.diff?.isEmpty === false && props.preview.diff}>
        {(diff) => (
          <PluginUpdateDiffView
            diff={diff()}
            riskText={t('plugins.permissionsDialog.addsRisk')}
          />
        )}
      </Show>

      {/* Not something the plugin asks for: it is there already, whoever wrote it. */}
      <Show when={access().length > 0}>
        <div
          class='gap-2 rounded-md p-3 flex shrink-0 flex-col border border-warning'
          data-testid='plugin-settings-access'
        >
          <PluginAccessList
            label={t('plugins.permissionsDialog.access')}
            access={access()}
          />
          <Show when={props.preview.wideSettingsHosts.length > 0}>
            <span class='text-sm text-warning-soft-foreground'>
              {t('plugin.allowedHostsWide')}
            </span>
          </Show>
        </div>
      </Show>

      <Show when={props.preview.diff} fallback={sections()}>
        <DialogDisclosure label={t('plugins.permissionsDialog.allPermissions')}>
          <div class='mt-3 gap-4 flex flex-col'>{sections()}</div>
        </DialogDisclosure>
      </Show>
    </>
  );
};
