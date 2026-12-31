import type { TFunction } from '@/shared/i18n';

import { showInvisible, type SourceWarning } from '@/features/plugins';

import type {
  PluginImportPreview,
  ProviderPluginPreview,
} from './pluginProvider';

export type PluginPreview = PluginImportPreview | ProviderPluginPreview;
export type PluginReplacement = NonNullable<PluginPreview['replaces']>;

/** What to say when the link leads to another repository, `identifier`, than it names. */
export const getRedirectWarning = (
  preview: PluginPreview,
  t: TFunction,
): { identifier: string; warning: SourceWarning } | undefined =>
  'redirectedFrom' in preview && preview.redirectedFrom
    ? {
        identifier: preview.identifier,
        warning: {
          message: t('plugins.linkRedirect.warning'),
          expected: {
            label: t('plugins.linkRedirect.from'),
            identifier: preview.redirectedFrom,
          },
        },
      }
    : undefined;

/**
 * What to say when the repository has the name of the one the plugin came from, and is another.
 * Louder than any other change of the source: nothing else on the screen looks changed.
 */
export const getOtherRepositoryWarning = (
  preview: PluginPreview,
  t: TFunction,
): { identifier: string; warning: SourceWarning } | undefined =>
  'replacedSource' in preview &&
  preview.replacedSource?.type === 'other_repository'
    ? {
        identifier: preview.identifier,
        warning: { message: t('plugins.replacement.fromOtherRepository') },
      }
    : undefined;

/** What to say when the plugin would no longer come from where it came. */
export const getSourceChangeWarning = (
  preview: PluginPreview,
  t: TFunction,
): string | undefined => {
  // A file: a plugin that came from a provider stops being updated from it. The source is read
  // from the plugin's folder, where anything can be written.
  if (!('identifier' in preview)) {
    const source = preview.replaces?.source;

    return source?.source === 'remote'
      ? t('plugins.replacement.fromSource', {
          identifier: showInvisible(source.identifier),
        })
      : undefined;
  }

  const next = preview.identifier;
  const status = preview.replacedSource;

  if (!status) {
    return undefined;
  }

  switch (status.type) {
    case 'changed':
      return t('plugins.replacement.installedFromOtherSource', {
        identifier: showInvisible(status.installedFrom),
        next,
      });
    case 'recorded_elsewhere':
      return t('plugins.replacement.fromOtherSource', {
        identifier: showInvisible(status.identifier),
        next,
      });
    case 'file':
      return t('plugins.replacement.fromFile', { next });
    case 'unknown':
      return t('plugins.replacement.fromUnknownSource', { next });
    // Said by the warning above the notice.
    case 'other_repository':
    case 'confirmed':
    case 'name_only':
    case 'unconfirmed':
      return undefined;
    default:
      // A status added in the core must not pass without a word.
      return status satisfies never;
  }
};

/** What to say when the plugin seems to come from the same place, and it is not certain. */
export const getSourceNote = (
  preview: PluginPreview,
  t: TFunction,
): string | undefined => {
  if (!('identifier' in preview)) {
    return undefined;
  }

  switch (preview.replacedSource?.type) {
    case 'name_only':
      return t('plugins.replacement.sourceNameOnly');
    case 'unconfirmed':
      return t('plugins.replacement.sourceUnconfirmed');
    default:
      return undefined;
  }
};
