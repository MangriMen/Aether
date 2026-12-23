import { useQueryClient } from '@tanstack/solid-query';
import { createEffect } from 'solid-js';

import { eventsEvents, useEventListener } from '@/platform/ipc';

import { javaCache } from './javaCache';
import { useActiveJavaInstallations } from './javaQueries';

const ACTIVE_INSTALLATIONS_POLL_INTERVAL = 1000;

export const useJavaInstallationListener = () => {
  const queryClient = useQueryClient();
  const activeInstallations = useActiveJavaInstallations({
    pollInterval: ACTIVE_INSTALLATIONS_POLL_INTERVAL,
  });

  // A version is active until the backend has stored it, so the list is up to date once the
  // version is gone. The last progress event comes earlier than that.
  createEffect(
    () => activeInstallations.data(),
    (current, previous) => {
      if (previous?.some((version) => !current?.includes(version))) {
        void javaCache.invalidate.list(queryClient);
      }
    },
  );

  useEventListener(eventsEvents.progressEventDto, (e) => {
    if (e.payload.event.type !== 'java_download') {
      return;
    }

    const isTracked = activeInstallations
      .data()
      ?.includes(e.payload.event.version);
    const isFinal = e.payload.fraction === null;

    if (!isTracked || isFinal) {
      // Progress comes often: it joins the request in flight instead of restarting it.
      void javaCache.invalidate.activeInstallations(queryClient, {
        cancelRefetch: isFinal,
      });
    }

    // An install too short to be seen as active leaves only this to go by.
    if (isFinal && !isTracked) {
      void javaCache.invalidate.list(queryClient);
    }
  });
};
