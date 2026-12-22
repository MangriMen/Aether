import * as v from 'valibot';
import { describe, expect, it } from 'vitest';

import { translateSchemaError } from '@/test/translateSchemaError';

import { PluginSettingsSchema } from '../pluginSettingsSchema';

describe('PluginSettingsSchema', () => {
  it('asks for a host name instead of a blank one', () => {
    expect(
      translateSchemaError(PluginSettingsSchema, { allowedHosts: ['  '] }),
    ).toBe('Enter a host name');
  });

  it('should trim hosts and let a glob through', () => {
    const result = v.safeParse(PluginSettingsSchema, {
      allowedHosts: [' *.example.com ', '*'],
    });

    expect(result.success).toBe(true);
    expect(result.success && result.output.allowedHosts).toEqual([
      '*.example.com',
      '*',
    ]);
  });
});
