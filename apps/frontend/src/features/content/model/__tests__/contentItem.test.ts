import { describe, expect, it } from 'vitest';

import { isSameProvider } from '../contentItem';

const provider = { pluginId: 'aether', capabilityId: 'modrinth' };

describe('isSameProvider', () => {
  it.each([
    ['both halves match', provider, { ...provider }, true],
    ['the plugin differs', provider, { ...provider, pluginId: 'x' }, false],
    [
      'the capability differs',
      provider,
      { ...provider, capabilityId: 'x' },
      false,
    ],
    ['only one is chosen', provider, undefined, false],
    ['neither is chosen', undefined, undefined, true],
  ])('should_tell_whether_%s', (_, a, b, expected) => {
    expect(isSameProvider(a, b)).toBe(expected);
  });
});
