import { describe, expect, it } from 'vitest';

import { translateSchemaError } from '@/test/translateSchemaError';

import { ImportInstanceSchema } from '../importInstanceValidation';

describe('ImportInstanceSchema', () => {
  it.each(['', undefined])('asks for a path instead of %j', (path) => {
    expect(translateSchemaError(ImportInstanceSchema, { path })).toBe(
      'Enter a path',
    );
  });
});
