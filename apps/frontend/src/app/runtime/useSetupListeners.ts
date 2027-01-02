import {
  useMicaUpdateListener,
  useTransparencyUpdateListener,
} from '@/features/appearance';
import {
  useContentInstallsListener,
  useContentProvidersListener,
} from '@/features/content';
import { useWarningEventsListener } from '@/features/errors';
import {
  useInstanceEventsListener,
  usePostExitHookFailedListener,
  useProcessCrashListener,
} from '@/features/instance';
import {
  usePackGameWaitingListener,
  usePackOptionalFilesListener,
  usePackUpdateFailedListener,
} from '@/features/instance-pack';
import { useJavaEventsListener } from '@/features/java';
import {
  useAllowBlockedAddress,
  useAllowRefusedHost,
  usePluginEventListener,
} from '@/features/plugins';
import { useProgressEventsListener } from '@/features/progress';
import { useCacheEventListener } from '@/features/settings';
import { useUpdateSync } from '@/features/update';

export const useSetupListeners = () => {
  useInstanceEventsListener();
  usePackGameWaitingListener();
  usePackOptionalFilesListener();
  usePackUpdateFailedListener();
  useWarningEventsListener();
  useProgressEventsListener();
  usePluginEventListener();
  useContentProvidersListener();
  useContentInstallsListener();
  // Error toasts of a refused host offer to allow it.
  useAllowRefusedHost();
  // ... and of a blocked local address offer to allow it, behind a warning.
  useAllowBlockedAddress();
  useProcessCrashListener();
  usePostExitHookFailedListener();
  useJavaEventsListener();
  useCacheEventListener();

  useMicaUpdateListener();
  useTransparencyUpdateListener();

  useUpdateSync();
};
