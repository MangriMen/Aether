import { describe, expect, it } from 'vitest';

import type { ContentItem } from '../contentItem';

import { contentKeys } from '../../api/contentQueryKeys';
import { toSectionContentItem } from '../contentItem';
import { createContentPageHref } from '../contentSearchParams';

const modrinth = { pluginId: 'aether', capabilityId: 'modrinth' };

const item = { id: 'abc', contentType: 'mod' } as ContentItem;

describe('a datapack opened from its section', () => {
  it('keeps the section in the link to its page', () => {
    expect(
      createContentPageHref('abc', {
        instanceId: undefined,
        providerId: modrinth,
        contentType: 'datapack',
      }),
    ).toBe(
      '/content/abc?plugin=aether&capability=modrinth&contentType=datapack',
    );
  });

  it('is a datapack on its page', () => {
    expect(toSectionContentItem(item, 'datapack', modrinth).contentType).toBe(
      'datapack',
    );
  });

  it('is left as it is elsewhere, and for a plugin provider', () => {
    expect(toSectionContentItem(item, 'mod', modrinth)).toBe(item);
    expect(toSectionContentItem(item, undefined, modrinth)).toBe(item);
    expect(
      toSectionContentItem(item, 'datapack', {
        pluginId: 'plugin',
        capabilityId: 'modrinth',
      }),
    ).toBe(item);
  });

  it('asks about compatibility apart from the same content as a mod', () => {
    const key = (contentType: ContentItem['contentType']) =>
      contentKeys.compatibility(['instance'], {
        providerId: modrinth,
        contentItem: { ...item, contentType },
        versionId: null,
      });

    expect(key('datapack')).not.toEqual(key('mod'));
  });
});
