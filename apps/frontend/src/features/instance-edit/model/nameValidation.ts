import * as v from 'valibot';

import { GeneralSettingsSchema } from './generalSettingsSchema';

export type InstanceNameValidation =
  | { valid: true; name: string }
  | { valid: false; message: string };

/** Trims the name and reports the first schema violation, if any. */
export const validateInstanceName = (input: string): InstanceNameValidation => {
  const result = v.safeParse(GeneralSettingsSchema.entries.name, input);

  if (result.success) {
    return { valid: true, name: result.output };
  }

  return { valid: false, message: result.issues[0].message };
};
