import * as v from 'valibot';

import { createI18nError } from '@/shared/i18n';

const MAX_NAME_LENGTH = 64;

export const GroupFormSchema = v.object({
  name: v.pipe(
    v.string(),
    v.trim(),
    v.nonEmpty(createI18nError('home.groups.nameEmpty')),
    // By characters, as the core counts them, and not by UTF-16 units.
    v.check(
      (name) => [...name].length <= MAX_NAME_LENGTH,
      createI18nError('home.groups.nameLong'),
    ),
  ),
});

export type GroupFormValues = v.InferOutput<typeof GroupFormSchema>;
