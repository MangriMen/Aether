import type { FrontendError } from '@/platform/bindings/errors';

import { getCauseOf, isRecord } from './payload';

export type LauncherError = FrontendError;

export function isLauncherError(error: unknown): error is FrontendError {
  return (
    error !== null &&
    typeof error === 'object' &&
    'type' in error &&
    'payload' in error &&
    typeof error.type === 'string' &&
    isRecord(error.payload) &&
    typeof error.payload.code === 'string'
  );
}

/** The user called the install off: nothing failed, so nothing to report. */
export const isCancelledError = (error: unknown): boolean =>
  isLauncherError(error) &&
  (error.type === 'instance' || error.type === 'java') &&
  error.payload.code === 'CANCELLED';

/**
 * Only the raw text tells what happened, so it is shown open: nothing categorized the failure,
 * or a plugin explains it in its own words.
 */
export const isToldByDetails = (error: unknown): boolean => {
  if (!isLauncherError(error)) {
    return false;
  }

  return error.type === 'plugin'
    ? error.payload.code === 'MANUAL_DOWNLOADS_NEEDED' ||
        (error.payload.code === 'FUNCTION_CALL_FAILED' &&
          error.payload.payload.reason.code === 'PLUGIN')
    : error.type === 'application' && error.payload.code === 'INTERNAL';
};

/** The provider does not do what was asked of it (an optional operation it lacks). */
export const isUnsupportedOperationError = (error: unknown): boolean =>
  isLauncherError(error) &&
  error.type === 'instance' &&
  error.payload.code === 'UNSUPPORTED_OPERATION';

/** The raw text of a cause nobody could categorize; the only kind of cause that carries any. */
const getUnknownDetails = (cause: unknown): string | undefined =>
  isRecord(cause) &&
  cause.type === 'unknown' &&
  typeof cause.details === 'string'
    ? cause.details
    : undefined;

/** The raw text of an unknown cause held by a reason (`{ code, payload: { cause } }`). Only `ErrorDetails` may show it. */
export const getReasonDetails = (reason: unknown): string | undefined => {
  const cause =
    isRecord(reason) && isRecord(reason.payload)
      ? reason.payload.cause
      : undefined;

  return getUnknownDetails(cause);
};

/**
 * The raw text of a failure nobody could categorize, looked up in the error and in the
 * errors nested in it (a whole error, or one of a feature such as a manifest error).
 * Only `ErrorDetails` may show it.
 */
export const getErrorDetails = (error: unknown): string | undefined => {
  if (!isLauncherError(error)) {
    return undefined;
  }

  const payload: unknown = error.payload;
  const inner = isRecord(payload) ? payload.payload : undefined;

  if (!isRecord(inner)) {
    return undefined;
  }

  const cause = getCauseOf(inner);

  if (isRecord(cause) && cause.type === 'unknown') {
    return getUnknownDetails(cause);
  }

  return getErrorDetails(inner.error) ?? getReasonDetails(inner.error);
};
