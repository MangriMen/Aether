import * as v from 'valibot';

import { ALLOWED_PATH_REJECTIONS } from '@/features/plugins';
import { createI18nError } from '@/shared/i18n';

const hostError = createI18nError('validation.hostRequired');

export const AllowedHostSchema = v.pipe(
  v.string(hostError),
  v.trim(),
  v.minLength(1, hostError),
);

const pathError = createI18nError('validation.pathRequired');

/** Either side of a folder mapping, as typed into the row editor. */
export const AllowedPathSideSchema = v.pipe(
  v.string(pathError),
  v.trim(),
  v.minLength(1, pathError),
);

// Not checked here: an edit sends the saved folders back, and the core judges them.
const AllowedPathSchema = v.object({
  hostPath: v.string(),
  pluginPath: v.string(),
  readOnly: v.optional(v.boolean(), true),
  // Set on a saved folder the launcher did not read, and why. Such a folder is shown but never
  // given to the plugin; editing it makes it an ordinary one.
  ignoredReason: v.optional(v.picklist(ALLOWED_PATH_REJECTIONS)),
});

export type AllowedPathValue = v.InferInput<typeof AllowedPathSchema>;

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
