import * as v from 'valibot';

import type { ModLoader } from '@/features/minecraft';

import { MOD_LOADERS } from '@/features/minecraft';
import { createI18nError } from '@/shared/i18n';

const ModLoaderSchema = v.picklist(
  MOD_LOADERS as [ModLoader, ...ModLoader[]],
  createI18nError('validation.loaderRequired'),
);

export const CreateCustomInstanceSchema = v.pipe(
  v.object({
    name: v.pipe(
      v.string(createI18nError('validation.nameRequired')),
      v.minLength(1, createI18nError('validation.nameRequired')),
      v.maxLength(64, createI18nError('validation.nameTooLong')),
    ),
    gameVersion: v.pipe(
      v.string(createI18nError('validation.gameVersionRequired')),
      v.minLength(1, createI18nError('validation.gameVersionRequired')),
    ),
    loader: ModLoaderSchema,
    loaderVersionType: v.optional(v.string()),
    loaderVersion: v.optional(v.string()),
  }),
  v.forward(
    v.check(
      // Vanilla has no loader version, whatever the hidden advanced section holds.
      (data) =>
        data.loader === 'vanilla' ||
        !(data.loaderVersionType === 'other' && !data.loaderVersion),
      createI18nError('validation.loaderVersionRequired'),
    ),
    ['loaderVersion'],
  ),
);

export type CreateCustomInstanceSchemaOutput = v.InferOutput<
  typeof CreateCustomInstanceSchema
>;
