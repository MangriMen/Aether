import * as v from 'valibot';

import { createI18nError } from '@/shared/i18n';

const NameSchema = v.pipe(
  v.string(),
  v.trim(),
  v.minLength(1, createI18nError('generalSettingsError.name.minLength')),
  v.maxLength(64, createI18nError('generalSettingsError.name.maxLength')),
);
// .regex(/^[a-zA-Z0-9]+$/, 'generalSettingsError.name.invalidSymbol')

export const GeneralSettingsSchema = v.object({
  name: NameSchema,
  icon: v.optional(v.nullable(v.string())),
});

export type GeneralSettingsSchemaInput = v.InferInput<
  typeof GeneralSettingsSchema
>;
export type GeneralSettingsSchemaOutput = v.InferOutput<
  typeof GeneralSettingsSchema
>;
