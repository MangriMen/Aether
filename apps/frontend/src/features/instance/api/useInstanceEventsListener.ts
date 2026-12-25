import { useQueryClient } from '@tanstack/solid-query';

import { instanceEvents, useEventListener } from '@/platform/ipc';
import { logDebug } from '@/shared/log';

import { instanceCache } from './instanceCache';

export const useInstanceEventsListener = () => {
  const queryClient = useQueryClient();

  useEventListener(instanceEvents.instanceEventDto, (e) => {
    logDebug('[EVENT][DEBUG]', e);

    if (
      e.payload.event === 'launch_started' ||
      e.payload.event === 'launch_ended'
    ) {
      // The launch state is the running instances' business, and the instance did not change.
      return;
    }

    if (e.payload.event === 'content_synced') {
      // Only the content's metadata and icons changed.
      void instanceCache.invalidate.content(queryClient, e.payload.instanceId);
      return;
    }

    instanceCache.invalidate.data(queryClient, e.payload.instanceId);
  });
};
