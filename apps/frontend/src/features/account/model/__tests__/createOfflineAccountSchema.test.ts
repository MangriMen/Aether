import { describe, expect, it } from 'vitest';

import { translateSchemaError } from '@/test/translateSchemaError';

import { CreateOfflineAccountSchema } from '../createOfflineAccountSchema';

describe('CreateOfflineAccountSchema', () => {
  it.each([
    ['ab', 'Username must be between 3 and 16 characters'],
    ['bad name!', 'Use only Latin letters, numbers, and underscores'],
  ])('explains why %j is refused', (username, text) => {
    expect(translateSchemaError(CreateOfflineAccountSchema, { username })).toBe(
      text,
    );
  });
});
