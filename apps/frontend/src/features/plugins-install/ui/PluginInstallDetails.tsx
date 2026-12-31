import { Show, type Component } from 'solid-js';

import { PluginSourceWarning } from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';

import {
  getOtherRepositoryWarning,
  getRedirectWarning,
  getSourceChangeWarning,
  getSourceNote,
  type PluginPreview,
} from '../model/pluginReplacement';
import { PluginManifestDetails } from './PluginManifestDetails';
import { PluginReplacementNotice } from './PluginReplacementNotice';

export type PluginInstallDetailsProps = {
  preview: PluginPreview;
  fallbackName: string;
};

/** All that is shown before a plugin is installed: what it replaces or inherits, and asks for. */
export const PluginInstallDetails: Component<PluginInstallDetailsProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  return (
    // What the install changes comes first: the plugin's own text below it has no bound to
    // trust, and must not push it out of sight.
    <>
      <Show when={getRedirectWarning(props.preview, t)}>
        {(redirect) => (
          <PluginSourceWarning
            {...redirect()}
            // Of the two, the next one matters more.
            isQuiet={getOtherRepositoryWarning(props.preview, t) !== undefined}
          />
        )}
      </Show>
      <Show when={getOtherRepositoryWarning(props.preview, t)}>
        {(other) => <PluginSourceWarning {...other()} />}
      </Show>
      <Show when={props.preview.replaces}>
        {(replaces) => (
          <PluginReplacementNotice
            replaces={replaces()}
            sourceChange={getSourceChangeWarning(props.preview, t)}
            sourceNote={getSourceNote(props.preview, t)}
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
