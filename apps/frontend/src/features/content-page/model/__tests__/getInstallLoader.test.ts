import { describe, expect, it } from 'vitest';

import { getInstallLoader } from '../getInstallLoader';

describe('getInstallLoader', () => {
  it.each([
    ['the instance loader first', 'fabric', 'forge', 'fabric'],
    [
      'the filter loader when the instance has none',
      undefined,
      'forge',
      'forge',
    ],
    ['no filter loader that is not a loader name', undefined, 'neo', undefined],
    ['no loader when neither gives one', undefined, undefined, undefined],
  ] as const)('takes for a mod %s', (_, instance, filter, expected) => {
    expect(getInstallLoader('mod', instance, filter)).toBe(expected);
  });

  it.each(['resourcepack', 'shaderpack', 'datapack'] as const)(
    'has no loader when the content is a %s',
    (contentType) => {
      expect(getInstallLoader(contentType, 'fabric', 'forge')).toBeUndefined();
    },
  );
});
