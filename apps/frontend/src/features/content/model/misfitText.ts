import type { TFunction } from '@/shared/i18n';

import { MOD_LOADER_NAMES } from '@/features/minecraft';
import { formatAlternatives } from '@/shared/format';

import type { ContentFitTarget, ContentMisfit } from './contentFit';

import { ContentType } from './contentType';
import { loaderSetup } from './loaderSetup';

export type MisfitTextParams = {
  /** Without one the provider refused the pair, though the lists allow it. */
  misfit: ContentMisfit | undefined;
  contentType: ContentType;
  /** The verdict is on one version, not on the project as a whole. */
  isVersion: boolean;
  target: ContentFitTarget;
};

/** Why content does not run in an instance, in a few words. */
export const getMisfitText = (
  t: TFunction,
  locale: string,
  { misfit, contentType, isVersion, target }: MisfitTextParams,
): string | undefined => {
  if (misfit?.kind === 'loader') {
    const names = misfit.loaders.map((loader) => MOD_LOADER_NAMES[loader]);

    return t('content.unsuitable.needs', {
      loaders: formatAlternatives(names, locale),
    });
  }

  // Only the pair is left to blame where neither list is at fault.
  const version =
    !misfit && contentType === ContentType.Mod && target.loader !== 'vanilla'
      ? loaderSetup(target)
      : target.gameVersion;

  return isVersion
    ? t('content.unsuitable.notFor', { version })
    : t('content.unsuitable.noGameVersion', { version });
};
