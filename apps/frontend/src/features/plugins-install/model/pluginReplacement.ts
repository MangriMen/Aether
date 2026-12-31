import type { TFunction } from '@/shared/i18n';

import { showInvisible } from '@/features/plugins';

import type {
  PluginImportPreview,
  ProviderPluginPreview,
} from './pluginProvider';

export type PluginPreview = PluginImportPreview | ProviderPluginPreview;
export type PluginReplacement = NonNullable<PluginPreview['replaces']>;

/**
 * What to say when the plugin would no longer come from where it came. The source of the
 * installed plugin is read from its folder, where anything can be written.
 */
export const getSourceChangeWarning = (
  preview: PluginPreview,
  t: TFunction,
): string | undefined => {
  const source = preview.replaces?.source;

  // A file: a plugin that came from a provider stops being updated from it.
  if (!('identifier' in preview)) {
    return source?.source === 'remote'
      ? t('plugins.replacement.fromSource', {
          identifier: showInvisible(source.identifier),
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
        identifier: showInvisible(source.identifier),
        next,
      });
    case 'local':
      return t('plugins.replacement.fromFile', { next });
    default:
      return t('plugins.replacement.fromUnknownSource', { next });
  }
};
