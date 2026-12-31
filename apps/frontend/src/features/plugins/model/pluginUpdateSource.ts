import type { TFunction } from '@/shared/i18n';

import type { PluginUpdatePreview } from './plugin';

/** That a plugin comes from another repository than the user may expect, and which that was. */
export type SourceWarning = {
  message: string | undefined;
  expectedLabel: string | undefined;
  expected: string;
};

export const getUpdateSourceWarning = (
  { status }: PluginUpdatePreview['source'],
  t: TFunction,
): SourceWarning | undefined => {
  switch (status.type) {
    case 'changed':
      return {
        message: t('plugins.updateDialog.sourceChanged'),
        expectedLabel: t('plugins.updateDialog.previousSource'),
        expected: status.installedFrom,
      };
    case 'redirected':
      return {
        message: t('plugins.updateDialog.sourceRedirected'),
        expectedLabel: t('plugins.updateDialog.redirectedFrom'),
        expected: status.from,
      };
    default:
      return undefined;
  }
};
