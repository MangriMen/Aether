import type { Accessor } from 'solid-js';

import { instanceCommands } from '@/platform/ipc';
import { useAnsweredQuery } from '@/shared/query';

import { contentKeys } from './contentQueryKeys';

/**
 * Which contents of the instance need the files at `contentPaths`. `data` stays `undefined` while
 * it is looked up, and when it cannot be.
 */
export const useContentDependents = (
  instanceId: Accessor<string>,
  contentPaths: Accessor<string[]>,
) =>
  useAnsweredQuery(() => {
    const id = instanceId();
    const paths = contentPaths();

    return {
      queryKey: contentKeys.dependents(id, paths),
      // Taking the signal drops a search whose question was closed: the next one asks anew
      // instead of joining it. The core finishes it all the same, and nobody reads it.
      queryFn: ({ signal }: { signal: AbortSignal }) => {
        signal.throwIfAborted();
        return instanceCommands.findContentDependents(id, paths);
      },
      // What is installed changes under it: an old answer is never shown.
      staleTime: 0,
      gcTime: 0,
      retry: false,
    };
  });
