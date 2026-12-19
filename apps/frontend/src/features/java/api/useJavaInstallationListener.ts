import { useQueryClient } from '@tanstack/solid-query';
import { onCleanup } from 'solid-js';

import { PROGRESS_EVENT_REMOVE_DELAY } from '@/features/events';
import { eventsEvents, useEventListener } from '@/platform/ipc';
import { loadedData } from '@/shared/query';

import { javaCache } from './javaCache';
import { useActiveJavaInstallations } from './javaQueries';

export const useJavaInstallationListener = () => {
  const queryClient = useQueryClient();
  const activeInstallations = useActiveJavaInstallations();

  let removeTimeoutId: number | undefined = undefined;

  useEventListener(eventsEvents.progressEventDto, (e) => {
    if (e.payload.event.type !== 'java_download') {
      return;
    }

    const version = e.payload.event.version;

    const currentActive = loadedData(activeInstallations) ?? [];
    const isAlreadyTracked = currentActive.includes(version);

    if (!isAlreadyTracked) {
      void javaCache.invalidate.getActiveInstallations(queryClient);
    }

    if (e.payload.fraction === null) {
      clearTimeout(removeTimeoutId);

      removeTimeoutId = window.setTimeout(() => {
        void javaCache.invalidate.list(queryClient);
        void javaCache.invalidate.getActiveInstallations(queryClient);
      }, PROGRESS_EVENT_REMOVE_DELAY);
    }
  });

  onCleanup(() => clearTimeout(removeTimeoutId));
};
