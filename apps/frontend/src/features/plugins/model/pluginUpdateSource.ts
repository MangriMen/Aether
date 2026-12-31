import type { TFunction } from '@/shared/i18n';

import type { PluginUpdatePreview } from './plugin';

/** That a plugin comes from another repository than the user may expect. */
export type SourceWarning = {
  message: string | undefined;
  /** What that one is called, unless it is the same name. */
  expected?: { label: string | undefined; identifier: string };
};

export const getUpdateSourceWarning = (
  { status }: PluginUpdatePreview['source'],
  t: TFunction,
): SourceWarning | undefined => {
  switch (status.type) {
    case 'changed':
    case 'renamed':
      return {
        message:
          status.type === 'renamed'
            ? t('plugins.updateDialog.sourceRenamed')
            : t('plugins.updateDialog.sourceChanged'),
        expected: {
          label: t('plugins.updateDialog.previousSource'),
          identifier: status.installedFrom,
        },
      };
    case 'other_repository':
      return { message: t('plugins.updateDialog.sourceOtherRepository') };
    case 'redirected':
      return {
        message: t('plugins.updateDialog.sourceRedirected'),
        expected: {
          label: t('plugins.updateDialog.redirectedFrom'),
          identifier: status.from,
        },
      };
    case 'confirmed':
    case 'name_only':
    case 'unconfirmed':
      return undefined;
    default:
      // A status added in the core must not pass without a word.
      return status satisfies never;
  }
};

/** Why the launcher does not vouch for a source that is no reason to warn. */
export const getUpdateSourceNote = (
  { status }: PluginUpdatePreview['source'],
  t: TFunction,
): string | undefined => {
  switch (status.type) {
    case 'name_only':
      return t('plugins.updateDialog.sourceNameOnly');
    case 'unconfirmed':
      return t('plugins.updateDialog.sourceUnconfirmed');
    default:
      return undefined;
  }
};
