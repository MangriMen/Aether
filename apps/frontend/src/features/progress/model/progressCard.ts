import type { TFunction } from '@/shared/i18n';

import { getTranslatedError } from '@/features/errors';
import { isNil } from '@/shared/utils';

import type { ProgressEvent } from './progressEvent';

const getOwnTitle = ({ event }: ProgressEvent, t: TFunction) => {
  switch (event.type) {
    case 'java_download':
      return t('events.javaDownloading', { version: event.version });
    case 'minecraft_version_download':
      return t('events.minecraftDownloading', { version: event.version });
    case 'minecraft_assets_download':
      return t('events.minecraftAssets', { count: event.fileCount });
    case 'file_download':
      return event.fileName;
    case 'minecraft_download':
      return t('events.gameInstalling');
    case 'instance_update':
    case 'zip_extract':
      return event.instanceName;
    case 'content_identification':
      return t('events.findingSources', { name: event.instanceName });
    case 'pack_download':
      return t('events.installing', {
        name: event.contentName ?? event.packName,
      });
    case 'pack_file_download':
      return event.packName;
    case 'plugin_download':
      return t('events.pluginDownload', { name: event.pluginName });
    case 'launcher_update':
      return t('events.launcherUpdating', { version: event.version });
  }
};

export const getProgressTitle = (payload: ProgressEvent, t: TFunction) => {
  const title = getOwnTitle(payload, t);

  // A mirror shows a shared download its install waits on.
  return isNil(payload.mirrorOf)
    ? title
    : t('events.waitingFor', { name: title ?? '' });
};

/** What is being installed by its name, where the title of the bar says what is done with it. */
export const getProgressName = (payload: ProgressEvent, t: TFunction) => {
  const { event } = payload;

  switch (event.type) {
    case 'minecraft_download':
      return event.instanceName;
    case 'pack_download':
      return event.contentName ?? event.packName;
    default:
      return getProgressTitle(payload, t) ?? '';
  }
};

/** The instance the content goes into, where the task goes by the name of the content. */
export const getProgressPlace = ({ event }: ProgressEvent) =>
  event.type === 'pack_download' && event.contentName
    ? event.packName
    : undefined;

/** What a running bar is busy with, by the code and the count the core sends. */
const getStageText = ({ stage, step, event }: ProgressEvent, t: TFunction) => {
  if (!stage) {
    return undefined;
  }

  if (stage === 'processing_loader' && step) {
    return t('events.processingLoaderStep', {
      current: step.current,
      total: step.total,
    });
  }

  // The bar of a game install goes by the instance, so the text names what comes.
  return stage === 'downloading' && event.type === 'minecraft_download'
    ? t('events.downloadingGame')
    : t(`events.stage.${stage}`);
};

export const getProgressMessage = (payload: ProgressEvent, t: TFunction) => {
  const { status, event } = payload;

  if (status.type === 'failed') {
    return getTranslatedError(status.error, t);
  }

  if (status.type === 'done') {
    return t('events.completed');
  }

  if (status.type === 'cancelled') {
    return t('events.cancelled');
  }

  if (payload.cancel === 'requested') {
    return t('events.cancelling');
  }

  if (event.type === 'launcher_update') {
    return t(`update.events.phase.${event.phase}`);
  }

  return getStageText(payload, t);
};

export const isProgressError = ({ status, event }: ProgressEvent) =>
  status.type === 'failed' ||
  (event.type === 'launcher_update' && event.phase === 'error');

/**
 * Whether the fraction of the bar says anything. Neither a plugin, which reports no steps, nor
 * a plan still being resolved, nor a source being asked about files has a count, and an update of
 * the launcher of an unknown size has no fraction while it runs.
 */
export const hasProgressPercent = ({
  stage,
  status,
  event,
  fraction,
  bytesTotal,
}: ProgressEvent) =>
  stage !== 'by_plugin' &&
  stage !== 'preparing' &&
  stage !== 'identifying' &&
  !(
    event.type === 'launcher_update' &&
    status.type === 'running' &&
    fraction === null &&
    bytesTotal === null
  );

export const getCancelLabel = (
  cancel: ProgressEvent['cancel'],
  t: TFunction,
) => {
  switch (cancel) {
    case 'requested':
      return t('events.cancelling');
    case 'closed':
      return t('events.cannotCancel');
    default:
      return t('events.cancel');
  }
};
