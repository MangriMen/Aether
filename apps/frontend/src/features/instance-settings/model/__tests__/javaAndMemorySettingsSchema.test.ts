import { describe, expect, it } from 'vitest';

import { translateSchemaError } from '@/test/translateSchemaError';

import { JavaAndMemorySettingsSchema } from '../javaAndMemorySettingsSchema';

describe('JavaAndMemorySettingsSchema', () => {
  it('names the refused part of the environment variables', () => {
    expect(
      translateSchemaError(JavaAndMemorySettingsSchema.entries.envVars, '1a=b'),
    ).toBe(
      'Invalid key 1a=b. A key may contain only Latin letters, digits and _ and must not start with a digit',
    );
  });
});
