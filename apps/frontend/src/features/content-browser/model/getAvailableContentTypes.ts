import type { ModLoader } from '@/features/minecraft';

import { getLoaderContentTypes, type ContentType } from '@/features/content';

export const getAvailableContentTypes = (
  instanceLoader: ModLoader | undefined,
  isInstanceContentPage: boolean,
): readonly ContentType[] | undefined => {
  if (!isInstanceContentPage) {
    // Undefined means all content types
    return;
  }

  if (!instanceLoader) {
    return [];
  }

  return getLoaderContentTypes(instanceLoader);
};
