import {
  getTranslatedMainError,
  isLauncherError,
  type LauncherError,
} from '@/features/errors';
import { useRunningInstancesContext } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';

type InstanceError = Extract<LauncherError, { type: 'instance' }>;

/** A change of a single file fails as `STORAGE`, a toggle names the files that did not change. */
type FileBusyError = InstanceError & {
  payload: Extract<
    InstanceError['payload'],
    { code: 'STORAGE' | 'CONTENT_STATE_CHANGE_FAILED' }
  >;
};

/** A file that another process holds cannot be deleted or renamed on Windows. */
const isFileBusyError = (err: unknown): err is FileBusyError =>
  isLauncherError(err) &&
  err.type === 'instance' &&
  (err.payload.code === 'STORAGE' ||
    err.payload.code === 'CONTENT_STATE_CHANGE_FAILED') &&
  err.payload.payload.cause.type === 'io' &&
  err.payload.payload.cause.kind === 'resource_busy';

/**
 * What to say instead of the error's own text where the running game is why a file of the
 * instance did not change: it is the likely holder, and closing it is what helps.
 */
export const useFileHeldByGame = () => {
  const [{ t }] = useTranslation();
  const [, { get: getRunning }] = useRunningInstancesContext();

  return (
    err: unknown,
    instanceId: string,
    /** How many files were asked to change: of several, the ones that did not are named. */
    asked = 1,
  ): string | undefined => {
    if (!getRunning(instanceId)?.isRunning || !isFileBusyError(err)) {
      return undefined;
    }

    if (asked > 1 && err.payload.code === 'CONTENT_STATE_CHANGE_FAILED') {
      const held =
        err.payload.payload.paths.length > 1
          ? t('content.filesHeldByGame')
          : t('content.fileHeldByGame');

      return `${getTranslatedMainError(err, t)}. ${held}`;
    }

    return t('content.fileHeldByGame');
  };
};
