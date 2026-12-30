import * as v from 'valibot';

import { createI18nError } from '@/shared/i18n';

/** Only what is typed. The choices are derived from what exists, see `selection.ts`. */
export const CreateCustomInstanceSchema = v.object({
  name: v.optional(
    v.pipe(
      v.string(),
      v.maxLength(64, createI18nError('validation.nameTooLong')),
    ),
    '',
  ),
});
