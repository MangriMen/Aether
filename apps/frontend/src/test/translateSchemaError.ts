import * as i18n from '@solid-primitives/i18n';
import * as v from 'valibot';

import { enDictionary, translateFormError } from '@/shared/i18n';

const dictionary = i18n.flatten(enDictionary);
export const tEn = i18n.translator(() => dictionary, i18n.resolveTemplate);

/** The English text a form shows for the first issue of the input. */
export const translateSchemaError = (schema: v.GenericSchema, input: unknown) =>
  translateFormError(tEn, v.safeParse(schema, input).issues?.[0].message);
