import type { Accessor } from 'solid-js';

import { cleanPluginText } from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';

import type { ProviderId } from '../model/contentItem';

import { useContent } from '../api/contentQueries';

/** A needed mod by name: the source is asked for it, its file name stands in. */
export const useDependencyName = (
  dependency: Accessor<{
    contentId?: string | null;
    fileName?: string | null;
  }>,
  providerId: Accessor<ProviderId>,
) => {
  const [{ t }] = useTranslation();

  const project = useContent(() => {
    const { contentId } = dependency();

    return contentId
      ? { contentId, providerId: { ...providerId() } }
      : undefined;
  });

  // Text of the source: nothing in it may reorder what stands around.
  return () =>
    cleanPluginText(project.data()?.name ?? dependency().fileName ?? '') ||
    t('content.dependencies.unnamed');
};
