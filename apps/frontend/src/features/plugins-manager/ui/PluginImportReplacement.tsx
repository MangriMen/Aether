import { For, Show, type Component } from 'solid-js';

import { PluginUpdateDiffView } from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import { FieldLabel } from '@/shared/ui-kit';

import type { PluginImportPreview } from '../model/pluginProvider';

type Replacement = NonNullable<PluginImportPreview['replaces']>;

/** What importing over an installed plugin replaces, and what the new build inherits. */
export const PluginImportReplacement: Component<{ replaces: Replacement }> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const remoteSource = () =>
    props.replaces.source?.source === 'remote'
      ? props.replaces.source
      : undefined;

  /** The access already given to the installed plugin, which the imported build gets as it is. */
  const access = () => [
    ...(props.replaces.settings?.allowedHosts ?? []),
    ...(props.replaces.settings?.localHosts ?? []),
    ...(props.replaces.settings?.allowedPaths ?? []).map(
      (path) =>
        `${path.hostPath} (${t(
          path.readOnly
            ? 'pluginSettings.readOnly'
            : 'pluginSettings.readWrite',
        )})`,
    ),
  ];

  return (
    <div
      class='gap-3 rounded-md p-3 flex flex-col border border-warning'
      data-testid='plugin-import-replacement'
    >
      <span class='text-sm font-medium'>
        <Show
          when={props.replaces.installed}
          fallback={t('plugins.importDialog.replacesUnreadable')}
        >
          {(installed) => (
            <span>
              {t('plugins.importDialog.replaces', {
                version: installed().version,
              })}
            </span>
          )}
        </Show>
      </span>

      <Show when={remoteSource()}>
        {(source) => (
          <span class='text-sm text-warning'>
            {t('plugins.importDialog.fromSource', {
              identifier: source().identifier,
            })}
          </span>
        )}
      </Show>

      <Show when={props.replaces.enabled}>
        <span class='text-sm text-warning'>
          {t('plugins.importDialog.enabled')}
        </span>
      </Show>

      <Show
        when={access().length > 0}
        fallback={
          <span class='text-sm'>{t('plugins.importDialog.keptCache')}</span>
        }
      >
        <div class='gap-1.5 flex flex-col'>
          <FieldLabel>{t('plugins.importDialog.kept')}</FieldLabel>
          <ul class='text-sm font-mono break-all'>
            <For each={access()}>{(entry) => <li>{entry}</li>}</For>
          </ul>
        </div>
      </Show>

      <Show when={props.replaces.installed}>
        {(installed) => <PluginUpdateDiffView diff={installed().diff} />}
      </Show>
    </div>
  );
};
