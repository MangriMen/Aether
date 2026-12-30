import type { TFunction } from '@/shared/i18n';

import type {
  PluginImportPreview,
  ProviderPluginPreview,
} from './pluginProvider';

export type PluginPreview = PluginImportPreview | ProviderPluginPreview;
export type PluginReplacement = NonNullable<PluginPreview['replaces']>;

/** The access already given to the installed plugin, which the new build gets as it is. */
export const getKeptAccess = (
  settings: PluginReplacement['settings'],
  t: TFunction,
): { target: string; mode?: string }[] => [
  ...[...(settings?.allowedHosts ?? []), ...(settings?.localHosts ?? [])].map(
    (target) => ({ target }),
  ),
  ...(settings?.allowedPaths ?? []).map((path) => ({
    target: path.hostPath,
    mode: t(
      path.readOnly ? 'pluginSettings.readOnly' : 'pluginSettings.readWrite',
    ),
  })),
];

/** What to say when the plugin would no longer come from where it came. */
export const getSourceChangeWarning = (
  preview: PluginPreview,
  t: TFunction,
): string | undefined => {
  const source = preview.replaces?.source;

  // A file: a plugin that came from a provider stops being updated from it.
  if (!('identifier' in preview)) {
    return source?.source === 'remote'
      ? t('plugins.replacement.fromSource', { identifier: source.identifier })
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
