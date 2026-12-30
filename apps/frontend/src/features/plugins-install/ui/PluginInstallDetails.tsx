import { For, Show, type Component } from 'solid-js';

import { PluginUpdateDiffView, TechnicalText } from '@/features/plugins';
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
  /** Said when the plugin would no longer come from where it came. */
  sourceChange?: string;
};

/** What installing over an installed plugin replaces, and what the new build inherits. */
const PluginReplacementNotice: Component<ReplacementProps> = (props) => {
  const [{ t }] = useTranslation();

  /** The access already given to the installed plugin, which the new build gets as it is. */
  const access = (): { target: string; mode?: string }[] => [
    ...[
      ...(props.replaces.settings?.allowedHosts ?? []),
      ...(props.replaces.settings?.localHosts ?? []),
    ].map((target) => ({ target })),
    ...(props.replaces.settings?.allowedPaths ?? []).map((path) => ({
      target: path.hostPath,
      mode: t(
        path.readOnly ? 'pluginSettings.readOnly' : 'pluginSettings.readWrite',
      ),
    })),
  ];

  return (
    <div
      class='gap-3 rounded-md p-3 flex shrink-0 flex-col border border-warning'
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

      <Show when={props.sourceChange}>
        {(warning) => (
          <span class='text-sm text-warning-soft-foreground'>{warning()}</span>
        )}
      </Show>

      <Show when={props.replaces.enabled}>
        <span class='text-sm text-warning-soft-foreground'>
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
          <ul class='text-sm'>
            <For each={access()}>
              {(entry) => (
                <li class='wrap-anywhere'>
                  <TechnicalText value={entry.target} />
                  <Show when={entry.mode}>{(mode) => ` (${mode()})`}</Show>
                </li>
              )}
            </For>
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
  fallbackName: string;
};

/** All that is shown before a plugin is installed: what it replaces or inherits, and asks for. */
export const PluginInstallDetails: Component<PluginInstallDetailsProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const sourceChange = () => {
    const preview = props.preview;
    const source = preview.replaces?.source;

    // A file: a plugin that came from a provider stops being updated from it.
    if (!('identifier' in preview)) {
      return source?.source === 'remote'
        ? t('plugins.replacement.fromSource', {
            identifier: source.identifier,
          })
        : undefined;
    }

    if (!preview.changesSource) {
      return undefined;
    }

    const next = preview.identifier;

    switch (source?.source) {
      case 'remote':
        return t('plugins.replacement.fromOtherSource', {
          identifier: source.identifier,
          next,
        });
      case 'local':
        return t('plugins.replacement.fromFile', { next });
      default:
        return t('plugins.replacement.fromUnknownSource', { next });
    }
  };

  return (
    // What the install changes comes first: the plugin's own text below it has no bound to
    // trust, and must not push it out of sight.
    <>
      <Show when={props.preview.replaces}>
        {(replaces) => (
          <PluginReplacementNotice
            replaces={replaces()}
            sourceChange={sourceChange()}
          />
        )}
      </Show>
      <Show when={props.preview.hasLeftoverCache}>
        <p class='text-sm text-warning-soft-foreground'>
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
