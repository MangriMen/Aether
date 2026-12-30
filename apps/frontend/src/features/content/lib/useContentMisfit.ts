import { createMemo, type Accessor } from 'solid-js';

import { useInstance } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';

import type { ContentType } from '../model/contentType';

import { useChecksCompatibility } from '../api/contentQueries';
import { useContentContext } from '../model/contentContext';
import { findMisfit, type ContentFitFacts } from '../model/contentFit';
import { ContentType as ContentTypes } from '../model/contentType';
import { getMisfitText } from '../model/misfitText';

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

    return getMisfitText(t, locale(), {
      misfit,
      contentType: current.contentType,
      isVersion: Boolean(current.isVersion),
      target,
    });
  });
};
