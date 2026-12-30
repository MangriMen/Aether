import { useQueryClient } from '@tanstack/solid-query';

import type {
  AtomicInstallParamsDto,
  ContentInstallDto,
  FrontendError,
} from '@/platform/bindings/instance';

import { instanceCache } from '@/features/instance';
import {
  instanceCommands,
  instanceEvents,
  useSnapshotListener,
} from '@/platform/ipc';
import { logError } from '@/shared/log';
import { noop } from '@/shared/utils';

import { useContentInstallStore } from '../model/contentInstallStore';
import { useInstallContent } from './contentMutations';
import { useReportInstallFailure } from './useReportInstallFailure';
import { useReportMissingDependencies } from './useReportMissingDependencies';

/**
 * The content installs the backend runs: the ones in progress on mount (the page may have been
 * reloaded during one), then live events of their start and end.
 */
export const useContentInstallsListener = () => {
  const queryClient = useQueryClient();
  const [, setStore] = useContentInstallStore();
  const reportMissing = useReportMissingDependencies();
  const reportFailure = useReportInstallFailure();
  const { mutate: install } = useInstallContent();

  // Told here and not by the page that asked: it may have been reloaded since.
  const reportNotInstalled = (
    params: AtomicInstallParamsDto,
    error: FrontendError,
  ) =>
    reportFailure(
      error,
      {
        payload: { type: 'atomic', data: params },
        name: params.contentName ?? params.contentId,
        isNewInstance: true,
      },
      (again) => void install(again).catch(noop),
    );

  const add = (install: ContentInstallDto) => {
    setStore((store) => {
      store.installs[install.installId] = install;
    });
  };

  // The entry goes once the contents show what was installed.
  const finish = async (installId: string, instanceId?: string | null) => {
    try {
      if (instanceId) {
        await instanceCache.invalidate.content(queryClient, instanceId);
      }
    } catch (error) {
      logError('Failed to read the contents after an install:', error);
    } finally {
      setStore((store) => {
        delete store.installs[installId];
      });
    }
  };

  useSnapshotListener(instanceEvents.contentInstallEventDto, {
    onEvent: ({ payload }) => {
      if (payload.type === 'new_instance_without_content') {
        reportNotInstalled(payload.params, payload.error);

        // The end of the install itself is told apart.
        return undefined;
      }

      if (payload.type === 'started') {
        const { installId, providerId, contentId, instanceId } = payload;

        add({ installId, providerId, contentId, instanceId });
      } else {
        void finish(payload.installId, payload.instanceId);
        void reportMissing(payload);
      }

      return payload.installId;
    },
    load: () => instanceCommands.listContentInstalls(),
    keyOf: (install) => install.installId,
    apply: add,
    errorMessage: 'Failed to list content installs:',
  });
};
