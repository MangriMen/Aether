import { describe, it, expect } from 'vitest';

import {
  createContentCatalogHref,
  createContentPageHref,
  decodeContentSearchParams,
  encodeContentSearchParams,
} from '../contentSearchParams';

describe('Content Search Params Mapping', () => {
  it('links to the catalog with the instance the page reads back', () => {
    const url = new URL(createContentCatalogHref('a b&c'), 'https://app');

    expect(url.pathname).toBe('/content');
    expect(
      decodeContentSearchParams(Object.fromEntries(url.searchParams))
        .instanceId,
    ).toBe('a b&c');
  });

  it('links to a project with the unlocked filters and no locked ones', () => {
    const url = new URL(
      createContentPageHref('c1', {
        instanceId: 'i1',
        providerId: undefined,
        filters: {
          unlockedLoader: true,
          loaders: ['forge', 'quilt'],
          // Locked: the instance's own, which the page of the project gets from it.
          gameVersions: ['1.20.1'],
        },
      }),
      'https://app',
    );

    expect(url.search).toBe(
      '?instance=i1&loaders=forge&loaders=quilt&unlockedLoader=true',
    );
  });

  describe('decodeContentSearchParams', () => {
    it.each([
      ['0', '500'],
      ['-1', '0'],
      ['1.5', '7'],
      ['abc', 'abc'],
      ['99999999999', '500'],
    ])(
      'should drop page %s and page size %s as out of range',
      (page, pageSize) => {
        const result = decodeContentSearchParams({ page, pageSize });

        expect(result.page).toBeUndefined();
        expect(result.pageSize).toBeUndefined();
      },
    );

    it('should correctly decode valid search params', () => {
      const raw = {
        instance: '123',
        page: '2',
        pageSize: '20',
        query: 'test-query',
        contentType: 'mod',
        gameVersions: ['1.20.1', '1.19.2'],
      };

      const result = decodeContentSearchParams(raw);

      expect(result).toEqual({
        instanceId: '123',
        page: 2,
        pageSize: 20,
        query: 'test-query',
        providerId: undefined,
        contentType: 'mod',
        gameVersions: ['1.20.1', '1.19.2'],
        loaders: undefined,
      });
    });

    it('should return undefined for invalid numbers or types', () => {
      const raw = {
        page: 'not-a-number',
        contentType: 'invalid-type',
      };

      const result = decodeContentSearchParams(raw);

      expect(result.page).toBeUndefined();
      expect(result.contentType).toBeUndefined();
    });

    it('should handle single string in array fields', () => {
      const raw = { gameVersions: '1.20.1' };
      const result = decodeContentSearchParams(raw);

      expect(result.gameVersions).toEqual(['1.20.1']);
    });
  });

  describe('encodeContentSearchParams', () => {
    it('should encode state to flat object and filter undefined', () => {
      const filters = {
        instanceId: '123',
        page: 1,
        query: '',
        gameVersions: [],
      };

      const result = encodeContentSearchParams(filters);

      expect(result).toEqual({
        instance: '123',
        page: '1',
      });
      expect(result.query).toBeUndefined();
      expect(result.gameVersions).toBeUndefined();
    });

    it('should correctly map instanceId to instance key', () => {
      const result = encodeContentSearchParams({ instanceId: 'abc' });
      expect(result.instance).toBe('abc');
      expect(result.instanceId).toBeUndefined();
    });

    it('should keep arrays as they are (letting router handle them)', () => {
      const versions = ['1.20.1', '1.18.2'];
      const result = encodeContentSearchParams({ gameVersions: versions });
      expect(result.gameVersions).toEqual(versions);
    });
  });

  describe('Symmetry (Round-trip)', () => {
    it('should maintain data integrity through decode and encode', () => {
      const originalParams = {
        instance: 'my-id',
        page: '5',
        query: 'search',
      };

      const decoded = decodeContentSearchParams(originalParams);
      const encoded = encodeContentSearchParams(decoded);

      expect(encoded).toEqual(originalParams);
    });
  });
});
