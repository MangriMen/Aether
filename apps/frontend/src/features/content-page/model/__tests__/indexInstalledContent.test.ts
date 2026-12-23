import { describe, expect, it } from 'vitest';

import type { ContentFile } from '@/features/content';

import { indexInstalledContent } from '../indexInstalledContent';

const providerId = { pluginId: 'plugin', capabilityId: 'provider' };

const file = (
  contentId: string,
  version: string | undefined,
  capabilityId = providerId.capabilityId,
) =>
  ({
    version,
    update: [
      {
        providerId: { ...providerId, capabilityId },
        info: { contentId },
      },
    ],
  }) as unknown as ContentFile;

describe('indexInstalledContent', () => {
  it('should_skip_a_file_without_a_version_or_an_id_of_the_provider', () => {
    const index = indexInstalledContent(
      [
        {
          instanceId: 'a',
          files: [file('c1', undefined), file('c2', 'v1', 'another')],
        },
      ],
      providerId,
    );

    expect(index).toEqual({});
  });

  it('should_keep_the_version_of_each_instance_that_has_the_project', () => {
    const index = indexInstalledContent(
      [
        { instanceId: 'a', files: [file('c1', 'v1'), file('c1', 'v2')] },
        { instanceId: 'b', files: [file('c1', 'v3')] },
      ],
      providerId,
    );

    expect(index).toEqual({ c1: { a: 'v1', b: 'v3' } });
  });
});
