import * as v from 'valibot';

import { createI18nError } from '@/shared/i18n';

const pathError = createI18nError('validation.pathRequired');

export const ImportInstanceSchema = v.object({
  path: v.pipe(v.string(pathError), v.minLength(1, pathError)),
});

export type ImportInstanceSchemaOutput = v.InferOutput<
  typeof ImportInstanceSchema
>;
