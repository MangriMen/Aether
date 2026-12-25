import type { TFunction } from '@/shared/i18n';

import { isRecord } from './payload';

const getIoCauseText = (kind: unknown, t: TFunction): string | undefined => {
  switch (kind) {
    case 'not_found':
      return t('errors.cause.io.notFound');
    case 'permission_denied':
      return t('errors.cause.io.permissionDenied');
    case 'already_exists':
      return t('errors.cause.io.alreadyExists');
    case 'storage_full':
      return t('errors.cause.io.storageFull');
    case 'read_only_filesystem':
      return t('errors.cause.io.readOnly');
    case 'resource_busy':
      return t('errors.cause.io.busy');
    case 'timed_out':
      return t('errors.cause.io.timedOut');
    case 'invalid_data':
      return t('errors.cause.io.invalidData');
    default:
      return undefined;
  }
};

const getNetworkCauseText = (
  kind: unknown,
  t: TFunction,
): string | undefined => {
  switch (kind) {
    case 'timeout':
      return t('errors.cause.network.timeout');
    case 'connect':
      return t('errors.cause.network.connect');
    case 'redirect':
      return t('errors.cause.network.redirect');
    case 'body':
      return t('errors.cause.network.body');
    default:
      return undefined;
  }
};

/** The translation of the category of a failure, or undefined when it has none to name. */
export const getCauseText = (
  cause: unknown,
  t: TFunction,
): string | undefined => {
  if (!isRecord(cause)) {
    return undefined;
  }

  switch (cause.type) {
    case 'io':
      return getIoCauseText(cause.kind, t);
    case 'network':
      return getNetworkCauseText(cause.kind, t);
    case 'http_status':
      return t('errors.cause.httpStatus', { status: Number(cause.status) });
    case 'parse':
      return typeof cause.line === 'number' && typeof cause.column === 'number'
        ? t('errors.cause.parse', { line: cause.line, column: cause.column })
        : t('errors.cause.parseNoPosition');
    case 'database':
      return t('errors.cause.database');
    default:
      return undefined;
  }
};
