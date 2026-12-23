import { describe, expect, it } from 'vitest';

import type { ContentPageSearchParams } from '@/features/content';
import type { Instance } from '@/features/instance';

import { resolveFilters } from '../resolveFilters';

const instance = { gameVersion: '1.20.1', loader: 'forge' } as Instance;

describe('resolveFilters', () => {
  it('should_prefer_the_url_over_the_instance_when_both_give_a_version_and_loader', () => {
    const filters = resolveFilters(instance, {
      gameVersions: ['1.21.4'],
      loaders: ['fabric'],
    } as ContentPageSearchParams);

    expect(filters.gameVersions).toEqual(['1.21.4']);
    expect(filters.loaders).toEqual(['fabric']);
  });
});
