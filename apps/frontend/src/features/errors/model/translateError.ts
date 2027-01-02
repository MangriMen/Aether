import type {
  ManifestErrorDto,
  PluginLoadFailureDto,
} from '@/platform/bindings/errors';
import type { WarningDto } from '@/platform/bindings/events';
import type { TFunction } from '@/shared/i18n';

import { formatDuration } from '@/shared/format';

import type { LauncherError } from './launcherError';

import { getCauseOf, isRecord } from './payload';
import { getCauseText } from './translateCause';

type LauncherErrorTranslateKey<E extends LauncherError> =
  E extends LauncherError ? `${E['type']}.${E['payload']['code']}` : never;

type LauncherErrorArgs<E extends LauncherError> = E extends LauncherError
  ? E['payload'] extends { payload: infer P }
    ? P
    : Record<string, never>
  : never;

const getLauncherErrorTranslationData = <E extends LauncherError>(
  error: E,
): {
  key: LauncherErrorTranslateKey<E>;
  args: LauncherErrorArgs<E> | undefined;
} => {
  const key = `${error.type}.${error.payload.code}`;
  const args = 'payload' in error.payload ? error.payload.payload : undefined;

  return {
    key: key as LauncherErrorTranslateKey<E>,
    args: args as LauncherErrorArgs<E>,
  };
};

/** A translatable reason (`{ code, payload? }`) replaces the raw argument of the same name. */
const withTranslatedReason = (
  key: string,
  args: unknown,
  t: TFunction,
): unknown => {
  if (!isRecord(args) || !isRecord(args.reason)) {
    return args;
  }

  const { code, payload } = args.reason;

  if (typeof code !== 'string') {
    return args;
  }

  const reasonKey = `errors.${key.replace('.', '.reason.')}.${code}`;

  return {
    ...args,
    reason:
      t(
        reasonKey as Parameters<TFunction>[0],
        withTranslatedNames(key, payload, t) as never,
      ) ?? reasonKey,
  };
};

/** Arguments that hold a raw name, and the group of `errors.<type>` that translates it. */
const TRANSLATED_NAMES = {
  field: 'field',
  entityType: 'entityType',
  hook: 'kind',
} as const;

/**
 * An argument that holds a raw name (of a field, of what a path is the path of) is translated
 * by `errors.<type>.<group>.<NAME>` when there is one, and kept as it is otherwise.
 */
const withTranslatedNames = (
  key: string,
  args: unknown,
  t: TFunction,
): unknown => {
  if (!isRecord(args)) {
    return args;
  }

  const type = key.split('.')[0];
  const translated: Record<string, unknown> = { ...args };

  for (const [arg, group] of Object.entries(TRANSLATED_NAMES)) {
    const name = args[arg];

    if (typeof name !== 'string') {
      continue;
    }

    const text = t(
      `errors.${type}.${group}.${name}` as Parameters<TFunction>[0],
    );

    if (typeof text === 'string') {
      translated[arg] = text;
    }
  }

  return translated;
};

const getCause = (error: LauncherError): unknown => {
  const payload: unknown = error.payload;

  return isRecord(payload) ? getCauseOf(payload.payload) : undefined;
};

/** Why a plugin manifest is refused, in the user's language. */
export const getTranslatedManifestError = (
  error: ManifestErrorDto,
  t: TFunction,
): string => {
  if (
    error.code === 'UNKNOWN_HOST_FUNCTIONS' ||
    error.code === 'UNKNOWN_PERMISSIONS'
  ) {
    const names = error.payload.names.map((name) => `\`${name}\``).join(', ');

    return t(`errors.plugin.manifest.${error.code}`, { names }) ?? '';
  }

  const args = 'payload' in error ? error.payload : undefined;

  return t(`errors.plugin.manifest.${error.code}`, args) ?? error.code;
};

/** Why the loader could not bring a plugin up, with the category of its cause when it has one. */
export const getTranslatedLoadFailure = (
  reason: PluginLoadFailureDto,
  t: TFunction,
): string => {
  const payload: unknown = 'payload' in reason ? reason.payload : undefined;
  const main =
    t(`errors.plugin.reason.LOAD_FAILED.${reason.code}`, payload as never) ??
    reason.code;
  const causeText = getCauseText(
    isRecord(payload) ? payload.cause : undefined,
    t,
  );

  return causeText ? `${main}: ${causeText}` : main;
};

/** What failed, without the category of its cause, for a caller that words the cause itself. */
export const getTranslatedMainError = (
  error: LauncherError,
  t: TFunction,
): string => {
  const { key, args } = getLauncherErrorTranslationData(error);

  return (
    t(
      `errors.${key}`,
      withFormattedArgs(
        key,
        withTranslatedReason(key, withTranslatedNames(key, args, t), t),
        t,
      ),
    ) ?? key
  );
};

export const getTranslatedError = (
  error: LauncherError,
  t: TFunction,
): string => {
  if (error.type === 'plugin' && error.payload.code === 'MANIFEST') {
    return getTranslatedManifestError(error.payload.payload.error, t);
  }

  // The other reasons share one text that lists the rules; this one the user cannot guess.
  if (
    error.type === 'plugin' &&
    error.payload.code === 'INVALID_ALLOWED_PATH' &&
    error.payload.payload.reason === 'host_link_replaceable'
  ) {
    const { path } = error.payload.payload;

    return (
      t('errors.plugin.reason.INVALID_ALLOWED_PATH.HOST_LINK_REPLACEABLE', {
        path,
      }) ?? path
    );
  }

  const main = getTranslatedMainError(error, t);
  const causeText = getCauseText(getCause(error), t);

  return causeText ? `${main}: ${causeText}` : main;
};

/** What the user is warned of, in their language, with the category of its cause when it has one. */
export const getTranslatedWarning = (
  warning: WarningDto,
  t: TFunction,
): string => {
  const payload: unknown = 'payload' in warning ? warning.payload : undefined;
  const main = t(`warnings.${warning.code}`, payload as never) ?? warning.code;
  const causeText = getCauseText(
    isRecord(payload) ? payload.cause : undefined,
    t,
  );

  return causeText ? `${main}: ${causeText}` : main;
};

/** Errors whose `seconds` is shown as a `duration`. */
const DURATION_KEYS: ReadonlySet<string> = new Set([
  'instance.PRELAUNCH_COMMAND_TIMEOUT',
  'java.PROPERTIES_TIMEOUT',
]);

/** The most names a message lists; the rest are counted. */
const MAX_LISTED_NAMES = 5;

const joinNames = (names: string[], t: TFunction): string => {
  const listed = names.slice(0, MAX_LISTED_NAMES).join(', ');
  const more = names.length - MAX_LISTED_NAMES;

  return more > 0
    ? `${listed} ${t('errors.moreItems', { count: more })}`
    : listed;
};

/** Values the core sends as raw numbers, turned into text in the language of the interface; a list of names reads as one, comma-separated. */
const withFormattedArgs = (
  key: string,
  args: unknown,
  t: TFunction,
): Parameters<TFunction>[1] => {
  if (
    DURATION_KEYS.has(key) &&
    args !== null &&
    typeof args === 'object' &&
    'seconds' in args
  ) {
    return {
      ...(args as Record<string, string | number | boolean>),
      // The language of the dictionary the message itself comes from.
      duration: formatDuration(
        Number(args.seconds),
        String(t('common.localeCode')),
      ),
    };
  }

  if (isRecord(args)) {
    return Object.fromEntries(
      Object.entries(args).map(([name, value]) => [
        name,
        Array.isArray(value) && value.every((item) => typeof item === 'string')
          ? joinNames(value, t)
          : value,
      ]),
    ) as Parameters<TFunction>[1];
  }

  return args as Parameters<TFunction>[1];
};
