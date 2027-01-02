import type { ManualDownloadDto } from '@/platform/bindings/errors';

import { getErrorDetails, isLauncherError } from '@/features/errors';

/** A file of a pack that only the user can download. */
export type ManualDownload = ManualDownloadDto;

export type ManualDownloads = {
  /** The instance an import has created; an update does not name the one it was asked for. */
  instanceId: string | undefined;
  files: ManualDownload[];
  /** What the plugin says of it in its own words. */
  details: string | undefined;
};

/** The files the user has to download, when that is what an install of a pack stopped at. */
export const getManualDownloads = (
  error: unknown,
): ManualDownloads | undefined => {
  if (
    !isLauncherError(error) ||
    error.type !== 'plugin' ||
    error.payload.code !== 'MANUAL_DOWNLOADS_NEEDED'
  ) {
    return undefined;
  }

  const { instanceId, downloads } = error.payload.payload;

  return {
    instanceId: instanceId ?? undefined,
    files: downloads,
    details: getErrorDetails(error),
  };
};

/** The site the page is on: an address can be written so that it reads as another one. */
export const getSite = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

/** The path of the folder a file goes to, in the folder of the instance at `instanceDir`. */
export const getDownloadFolder = (
  instanceDir: string,
  path: ManualDownload['path'],
) => {
  // The system is asked to open it, and that of Windows takes its own separator only.
  const separator = instanceDir.includes('\\') ? '\\' : '/';

  return [instanceDir, ...path.split('/').slice(0, -1)].join(separator);
};
