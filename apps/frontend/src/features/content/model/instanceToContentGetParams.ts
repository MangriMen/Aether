import type { Instance } from '@/features/instance';

import type { ContentGetParams } from './contentItem';

export const instanceToContentGetParams = (
  instance: Instance,
): ContentGetParams | undefined => {
  const packInfo = instance.packInfo;

  if (!packInfo) {
    return;
  }

  return {
    contentId: packInfo.modpackId,
    // A copy: the params go into a command, and serializing a store proxy there is an
    // untracked read.
    providerId: { ...packInfo.providerId },
  };
};
