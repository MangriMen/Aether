import { describe, expect, it } from 'vitest';

import { getPluginLabel } from '../plugin';

describe('getPluginLabel', () => {
  it('keeps the id beside the name, or alone without one', () => {
    expect(getPluginLabel('packwiz', 'Packwiz')).toBe('Packwiz (packwiz)');
    expect(getPluginLabel('packwiz', undefined)).toBe('packwiz');
    expect(getPluginLabel('packwiz', ' \u202e ')).toBe('packwiz');
  });

  it('strips what would reorder or break the sentence', () => {
    expect(getPluginLabel('evil', 'Nice\u202e\n\n\u2066 tool')).toBe(
      'Nice tool (evil)',
    );
  });

  it('cuts a long name, so that the id stays in sight', () => {
    expect(getPluginLabel('evil', 'a'.repeat(5000))).toBe(
      `${'a'.repeat(60)}… (evil)`,
    );
  });
});
