import * as v from 'valibot';

import { ALLOWED_PATH_REJECTIONS } from '@/features/plugins';
import { createI18nError } from '@/shared/i18n';

const hostError = createI18nError('validation.hostRequired');

export const AllowedHostSchema = v.pipe(
  v.string(hostError),
  v.trim(),
  v.minLength(1, hostError),
);

const AllowedPathSchema = v.object({
  hostPath: v.string(),
  pluginPath: v.string(),
  readOnly: v.optional(v.boolean(), true),
  // Set on a saved folder the launcher did not read, and why. Such a folder is shown but never
  // given to the plugin; editing it makes it an ordinary one.
  ignoredReason: v.optional(v.picklist(ALLOWED_PATH_REJECTIONS)),
});

export type AllowedPathValue = v.InferInput<typeof AllowedPathSchema>;
export type AllowedPathErrors = {
  hostPath?: string;
  pluginPath?: string;
};

export const PluginSettingsSchema = v.object({
  allowedHosts: v.pipe(
    v.optional(v.array(AllowedHostSchema)),
    v.transform((value) => value ?? []),
  ),
  allowedPaths: v.pipe(
    v.optional(v.array(AllowedPathSchema)),
    v.transform((value) => value ?? []),
  ),
});

export type PluginSettingsSchemaInput = v.InferInput<
  typeof PluginSettingsSchema
>;
export type PluginSettingsSchemaOutput = v.InferOutput<
  typeof PluginSettingsSchema
>;
