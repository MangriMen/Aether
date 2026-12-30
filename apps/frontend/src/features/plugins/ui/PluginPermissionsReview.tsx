import { Show, type Component } from 'solid-js';

import type { PluginPermissionsPreviewDto } from '@/platform/bindings/plugin';

import { useTranslation } from '@/shared/i18n';
import { DialogDisclosure } from '@/shared/ui-kit';

import { PluginPermissionSections } from './PluginPermissionSections';
import { PluginSettingsAccess } from './PluginSettingsAccess';
import { PluginUpdateDiffView } from './PluginUpdateDiffView';

/**
 * All an installed plugin may do once it is enabled. To a user who has agreed to some of it
 * before, what is new comes first, and all of it is a click away.
 */
export const PluginPermissionsReview: Component<{
  preview: PluginPermissionsPreviewDto;
}> = (props) => {
  const [{ t }] = useTranslation();

  const all = () => (
    <>
      <PluginSettingsAccess
        label={t('plugins.permissionsDialog.access')}
        settings={props.preview.settings}
        wideHosts={props.preview.wideSettingsHosts}
      />
      <PluginPermissionSections
        manifest={props.preview.manifest}
        capabilities={props.preview.capabilities}
      />
    </>
  );

  return (
    <Show when={props.preview.diff} fallback={all()}>
      {(diff) => (
        <>
          <Show when={!diff().isEmpty}>
            <PluginUpdateDiffView
              diff={diff()}
              riskText={t('plugins.permissionsDialog.addsRisk')}
            />
          </Show>
          <PluginSettingsAccess
            label={t('plugins.permissionsDialog.newAccess')}
            settings={props.preview.newAccess}
            wideHosts={props.preview.wideSettingsHosts}
          />
          <DialogDisclosure
            label={t('plugins.permissionsDialog.allPermissions')}
          >
            <div class='mt-3 gap-4 flex flex-col'>{all()}</div>
          </DialogDisclosure>
        </>
      )}
    </Show>
  );
};
