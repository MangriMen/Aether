import { createMemo, type Accessor } from 'solid-js';

import { useInstance } from '@/features/instance';
import { MOD_LOADER_NAMES } from '@/features/minecraft';
import { formatAlternatives } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';

import type { ContentType } from '../model/contentType';

import { useChecksCompatibility } from '../api/contentQueries';
import { useContentContext } from '../model/contentContext';
import { findMisfit, type ContentFitFacts } from '../model/contentFit';
import { ContentType as ContentTypes } from '../model/contentType';

export type MisfitSubject = ContentFitFacts & {
  contentType: ContentType;
  /** The facts are of one version, not of the project as a whole. */
  isVersion?: boolean;
};

/**
 * Why the content obviously does not run in the instance of the page, in words
 * for its install button; `undefined` where it may well run.
 */
export const useContentMisfit = (
  subject: Accessor<MisfitSubject | undefined>,
) => {
  const [{ t, locale }] = useTranslation();
  const [context] = useContentContext();

  const instance = useInstance(() => context.instanceId);
  const checksCompatibility = useChecksCompatibility(() => context.providerId);

  return createMemo((): string | undefined => {
    const current = subject();
    const target = instance.data();

    // A modpack makes its own instance.
    if (
      !current ||
      !target ||
      !checksCompatibility() ||
      current.contentType === ContentTypes.Modpack
    ) {
      return undefined;
    }

    const misfit = findMisfit(current.contentType, current, target);

    if (!misfit) {
      return undefined;
    }

    if (misfit.kind === 'loader') {
      const names = misfit.loaders.map((loader) => MOD_LOADER_NAMES[loader]);

      return t('content.unsuitable.needs', {
        loaders: formatAlternatives(names, locale()),
      });
    }

    return current.isVersion
      ? t('content.unsuitable.notFor', { version: target.gameVersion })
      : t('content.unsuitable.noGameVersion', { version: target.gameVersion });
  });
};
