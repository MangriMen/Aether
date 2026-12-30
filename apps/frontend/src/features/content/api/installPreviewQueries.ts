import { queryOptions, skipToken, useQueryClient } from '@tanstack/solid-query';
import { type Accessor } from 'solid-js';

import type { ContentInstallParamsDto } from '@/platform/bindings/instance';

import { instanceCommands } from '@/platform/ipc';
import { useAnsweredQuery } from '@/shared/query';

import { contentKeys } from './contentQueryKeys';

/** How long a press of "Install" waits to hear what comes along, before it installs anyway. */
export const PREVIEW_DEADLINE_MS = 3000;

const previewQuery = (payload: ContentInstallParamsDto | undefined) =>
  queryOptions({
    queryKey:
      payload?.type === 'atomic'
        ? contentKeys.installPreview(payload.data)
        : contentKeys.idle(),
    queryFn:
      payload?.type === 'atomic'
        ? () => instanceCommands.previewContentInstall(payload)
        : skipToken,
    enabled: payload?.type === 'atomic',
    // What is installed changes under it.
    staleTime: 0,
    retry: false,
  });

/** What installing would bring into the instance; `undefined` asks nothing. */
export const useInstallPreviewQuery = (
  payload: Accessor<ContentInstallParamsDto | undefined>,
) => useAnsweredQuery(() => previewQuery(payload()));

/** The same for a press of a button: `undefined` when it fails or takes too long. */
export const useFetchInstallPreview = () => {
  const queryClient = useQueryClient();

  return async (payload: ContentInstallParamsDto) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<undefined>((resolve) => {
      timer = setTimeout(() => resolve(undefined), PREVIEW_DEADLINE_MS);
    });

    try {
      return await Promise.race([
        queryClient.fetchQuery(previewQuery(payload)),
        deadline,
      ]);
    } catch {
      return undefined;
    } finally {
      clearTimeout(timer);
    }
  };
};
