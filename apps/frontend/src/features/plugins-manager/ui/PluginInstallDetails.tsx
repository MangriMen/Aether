import { For, Show, type Component } from 'solid-js';

import { PluginUpdateDiffView } from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import { FieldLabel } from '@/shared/ui-kit';

import type {
  PluginImportPreview,
  ProviderPluginPreview,
} from '../model/pluginProvider';

import { PluginManifestDetails } from './PluginManifestDetails';

type Preview = PluginImportPreview | ProviderPluginPreview;
type Replacement = NonNullable<Preview['replaces']>;

type ReplacementProps = {
  replaces: Replacement;
  /** Where the new build comes from; undefined when it is a file. */
  repository?: string;
};

/** What installing over an installed plugin replaces, and what the new build inherits. */
const PluginReplacementNotice: Component<ReplacementProps> = (props) => {
  const [{ t }] = useTranslation();

  /** Said when the plugin would no longer come from where it came. */
  const sourceChange = () => {
    const source = props.replaces.source;
    const next = props.repository;

    if (source?.source === 'local') {
      return next ? t('plugins.replacement.fromFile', { next }) : undefined;
    }

    if (source?.source !== 'remote') {
      return undefined;
    }

    const { identifier } = source;

    if (next === undefined) {
      return t('plugins.replacement.fromSource', { identifier });
    }

    // Repository names are case-insensitive.
    return identifier.toLowerCase() === next.toLowerCase()
      ? undefined
      : t('plugins.replacement.fromOtherSource', { identifier, next });
  };

  /** The access already given to the installed plugin, which the new build gets as it is. */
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
      data-testid='plugin-replacement'
    >
      <span class='text-sm font-medium'>
        <Show
          when={props.replaces.installed}
          fallback={t('plugins.replacement.replacesUnreadable')}
        >
          {(installed) => (
            <span>
              {t('plugins.replacement.replaces', {
                version: installed().version,
              })}
            </span>
          )}
        </Show>
      </span>

      <Show when={sourceChange()}>
        {(warning) => <span class='text-sm text-warning'>{warning()}</span>}
      </Show>

      <Show when={props.replaces.enabled}>
        <span class='text-sm text-warning'>
          {t('plugins.replacement.enabled')}
        </span>
      </Show>

      <Show
        when={access().length > 0}
        fallback={
          <span class='text-sm'>{t('plugins.replacement.keptCache')}</span>
        }
      >
        <div class='gap-1.5 flex flex-col'>
          <FieldLabel>{t('plugins.replacement.kept')}</FieldLabel>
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

export type PluginInstallDetailsProps = {
  preview: Preview;
  /** Where the build comes from; undefined when it is a file. */
  repository?: string;
  fallbackName: string;
};

/** All that is shown before a plugin is installed: what it replaces or inherits, and asks for. */
export const PluginInstallDetails: Component<PluginInstallDetailsProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  return (
    <>
      <Show when={props.preview.replaces}>
        {(replaces) => (
          <PluginReplacementNotice
            replaces={replaces()}
            repository={props.repository}
          />
        )}
      </Show>
      <Show when={props.preview.hasLeftoverCache}>
        <p class='text-sm text-warning'>
          {t('plugins.replacement.leftoverCache')}
        </p>
      </Show>
      <PluginManifestDetails
        manifest={props.preview.manifest}
        capabilities={props.preview.capabilities}
        fallbackName={props.fallbackName}
      />
    </>
  );
};
