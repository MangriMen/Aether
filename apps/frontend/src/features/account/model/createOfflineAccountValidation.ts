import * as v from 'valibot';

import { createI18nError } from '@/shared/i18n';

const MIN_USERNAME_LENGTH = 3;
const MAX_USERNAME_LENGTH = 16;

export type CreateOfflineAccountFormValues = {
  username: string;
};

const usernameLengthError = createI18nError(
  'errors.auth.INVALID_USERNAME_LENGTH',
  { min: MIN_USERNAME_LENGTH, max: MAX_USERNAME_LENGTH },
);

const UsernameSchema = v.pipe(
  v.string(),
  v.minLength(MIN_USERNAME_LENGTH, usernameLengthError),
  v.maxLength(MAX_USERNAME_LENGTH, usernameLengthError),
  v.regex(/^\w+$/, createI18nError('errors.auth.INVALID_USERNAME_CHARS')),
);

export const CreateOfflineAccountFormSchema = v.object({
  username: UsernameSchema,
});
