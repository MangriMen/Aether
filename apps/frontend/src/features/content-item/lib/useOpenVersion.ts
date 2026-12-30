import type { Accessor } from 'solid-js';

import { useContentContext, useContentVersion } from '@/features/content';

/**
 * The version open on the content page. The header and the screen of the version
 * both ask for it, and share one request.
 */
export const useOpenVersion = (versionId: Accessor<string | undefined>) => {
  const [context] = useContentContext();

  return useContentVersion(() => {
    const id = versionId();

    return id && context.providerId
      ? { versionId: id, providerId: context.providerId }
      : undefined;
  });
};
