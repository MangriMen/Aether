import { describe, expect, it } from 'vitest';

import { translateSchemaError } from '@/test/translateSchemaError';

import { CreateOfflineAccountFormSchema } from '../createOfflineAccountValidation';

describe('CreateOfflineAccountFormSchema', () => {
  it.each([
    ['ab', 'Username must be between 3 and 16 characters'],
    ['bad name!', 'Use only Latin letters, numbers, and underscores'],
  ])('explains why %j is refused', (username, text) => {
    expect(
      translateSchemaError(CreateOfflineAccountFormSchema, { username }),
    ).toBe(text);
  });
});
