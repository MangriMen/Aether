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
});

export type GeneralSettingsSchemaInput = v.InferInput<
  typeof GeneralSettingsSchema
>;
export type GeneralSettingsSchemaOutput = v.InferOutput<
  typeof GeneralSettingsSchema
>;

/** One saved change of the general tab. The icon is picked outside the form. */
export type GeneralSettingsChange = Partial<GeneralSettingsSchemaOutput> & {
  icon?: string | null;
};
