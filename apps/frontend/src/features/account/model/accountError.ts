import { isLauncherError, type LauncherError } from '@/features/errors';

/** A refusal of the username: shown under its field, not as a toast. */
export const isAuthValidationError = (
  error: unknown,
): error is Extract<LauncherError, { type: 'auth' }> =>
  isLauncherError(error) &&
  error.type === 'auth' &&
  (error.payload.code === 'INVALID_USERNAME_CHARS' ||
    error.payload.code === 'INVALID_USERNAME_LENGTH' ||
    error.payload.code === 'ACCOUNT_ALREADY_EXISTS');
