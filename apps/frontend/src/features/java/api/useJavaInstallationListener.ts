import { useQueryClient } from '@tanstack/solid-query';

import { javaEvents, useReadyEventListener } from '@/platform/ipc';

import { javaCache } from './javaCache';

export const useJavaInstallationListener = () => {
  const queryClient = useQueryClient();

  const reload = () => {
    void javaCache.invalidate.activeInstallations(queryClient);
    void javaCache.invalidate.list(queryClient);
  };

  // The backend says when an install starts or ends. It may have done so before the listener
  // was there, so both are read once more after that.
  void useReadyEventListener(javaEvents.javaEventDto, reload).then(
    (isReady) => {
      if (isReady) {
        reload();
      }
    },
  );
};
