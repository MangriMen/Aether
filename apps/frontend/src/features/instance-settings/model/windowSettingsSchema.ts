import * as v from 'valibot';

import { createI18nError } from '@/shared/i18n';

const invalidRangeError = createI18nError(
  'instanceSettings.windowError.resolution.invalidRange',
);

const ResolutionPartSchema = v.pipe(
  v.string(),
  v.trim(),
  v.minLength(
    1,
    createI18nError('instanceSettings.windowError.resolution.emptyValue'),
  ),
  v.regex(
    /^\d+$/,
    createI18nError('instanceSettings.windowError.resolution.invalidValue'),
  ),
  v.transform(Number),
  v.number(),
  v.minValue(1, invalidRangeError),
  v.maxValue(65535, invalidRangeError),
);

const ResolutionSchema = v.object({
  width: ResolutionPartSchema,
  height: ResolutionPartSchema,
});

export const WindowSettingsSchema = v.object({
  resolution: ResolutionSchema,
  forceFullscreen: v.optional(v.boolean()),
  overrideWindowSettings: v.optional(v.boolean()),
});

export type WindowSettingsSchemaInput = v.InferInput<
  typeof WindowSettingsSchema
>;
export type WindowSettingsSchemaOutput = v.InferOutput<
  typeof WindowSettingsSchema
>;
