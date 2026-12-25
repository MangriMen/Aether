import type { TFunction } from '@/shared/i18n';

import { jsonify } from '@/shared/utils';

import { isLauncherError } from './launcherError';
import { getTranslatedError } from './translateError';

/**
 * What to show for a failure of any shape: a launcher error in the user's language. For
 * anything else `fallback`, or the raw text where the caller has nothing better to say.
 */
export const describeError = (
  error: unknown,
  t: TFunction,
  fallback?: string,
): string => {
  if (isLauncherError(error)) {
    return getTranslatedError(error, t);
  }

  if (fallback !== undefined) {
    return fallback;
  }

  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === 'string') {
    return error;
  }

  // Nothing to serialize for `undefined` or a function, and a cycle or a bigint throws.
  // This runs on the crash screen too, where nothing would catch that.
  try {
    return jsonify(error) ?? String(error);
  } catch {
    return String(error);
  }
};
