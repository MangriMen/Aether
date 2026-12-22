import * as v from 'valibot';

import type { TFunction } from './i18nContext';
import type { Dictionary } from './locales';

const I18nErrorSchema = v.object({
  key: v.string(),
  values: v.optional(
    v.record(v.string(), v.union([v.string(), v.number(), v.boolean()])),
  ),
});

/** A key of a text; a key of a group of texts is not a message. */
type MessageKey = {
  [K in keyof Dictionary]: Dictionary[K] extends string ? K : never;
}[keyof Dictionary];

export const createI18nError = (
  key: MessageKey,
  values?: Record<string, string | number | boolean>,
): string => (values ? JSON.stringify({ key, values }) : key);

export const parseI18nError = (
  value: string,
):
  | {
      key: string;
      values: Record<string, string | number | boolean> | undefined;
    }
  | undefined => {
  let parsed: unknown;

  try {
    parsed = JSON.parse(value);
  } catch {
    return;
  }

  const result = v.safeParse(I18nErrorSchema, parsed);

  if (!result.success) {
    return;
  }

  return { key: result.output.key, values: result.output.values };
};

export const translateFormError = (t: TFunction, message?: string) => {
  if (message === undefined) {
    return;
  }

  const parsed = parseI18nError(message);
  const text: unknown = t(
    (parsed?.key ?? message) as keyof Dictionary,
    parsed?.values,
  );

  // Already translated text and a key of a group are not messages: show them as they are.
  return typeof text === 'string' ? text : message;
};
