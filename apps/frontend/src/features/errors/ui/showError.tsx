import type { JSX } from '@solidjs/web';

import type { TFunction } from '@/shared/i18n';
import type { ShowToastParams } from '@/shared/ui-kit';

import { showToast } from '@/shared/ui-kit';
import { isNil } from '@/shared/utils';

import { describeError } from '../model/describeError';
import { findErrorAction } from '../model/errorActions';
import {
  getErrorDetails,
  isInternalError,
  isLauncherError,
} from '../model/launcherError';
import { shortenUrls } from '../model/shortenUrls';
import { getTranslatedError } from '../model/translateError';
import { ErrorDetails } from './ErrorDetails';

export interface ShowErrorParams extends Omit<ShowToastParams, 'description'> {
  /** Anything thrown: a launcher error is a plain object, a Tauri plugin rejects with a string. */
  err: unknown;
  t: TFunction;
  /** Buttons of the caller beside the error's own content, which `action` would replace. */
  buttons?: () => JSX.Element;
  /** For a toast of a task: its addresses make it tall, and the task keeps them whole. */
  shortUrls?: boolean;
  /** Said instead of the error's own text, by a caller that knows better what happened. */
  description?: string;
}

// An error from elsewhere has no translation: its own text is all there is to tell why.
const getToastDetails = (err: unknown, t: TFunction): string | undefined => {
  if (isLauncherError(err)) {
    return getErrorDetails(err);
  }

  return isNil(err) ? undefined : describeError(err, t);
};

/**
 * Shows an error as a toast and logs nothing: the query client logs a failed mutation, so a
 * caller outside one logs the error itself.
 */
export const showError = ({
  err,
  t,
  variant = 'destructive',
  action: callerAction,
  buttons,
  shortUrls,
  description: callerDescription,
  ...params
}: ShowErrorParams) => {
  const launcherError = isLauncherError(err) ? err : undefined;

  const message = launcherError && getTranslatedError(launcherError, t);
  const description = message && shortUrls ? shortenUrls(message) : message;

  const details = getToastDetails(err, t);
  const renderDetails = details
    ? () => (
        <ErrorDetails
          details={details}
          defaultOpen={isInternalError(err)}
          t={t}
        />
      )
    : undefined;
  // A way to fix the error that a feature registered, shown above the raw text.
  const fix = launcherError && findErrorAction(launcherError);

  const content =
    buttons || fix
      ? () => (
          <div class='gap-2 flex flex-col'>
            {buttons?.()}
            {fix?.()}
            {renderDetails?.()}
          </div>
        )
      : renderDetails;

  return showToast({
    description: callerDescription ?? description,
    // The caller's own action wins; `action: undefined` from a caller must not wipe the others.
    action: callerAction ?? content,
    variant,
    ...params,
    // Something to press must not leave before it is pressed, whatever the caller says.
    persistent: callerAction || buttons || fix ? true : params.persistent,
  });
};
