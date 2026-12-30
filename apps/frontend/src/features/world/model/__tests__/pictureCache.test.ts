import { describe, expect, it } from 'vitest';

import { createPictureCache } from '../pictureCache';

const picture = { width: 10, height: 10 };

describe('createPictureCache', () => {
  it('should_drop_the_longest_unused_picture_when_it_is_over_the_limit', () => {
    const cache = createPictureCache(200);
    cache.set('first', picture);
    cache.set('second', picture);
    cache.get('first');

    cache.set('third', picture);

    expect(cache.get('second')).toBeUndefined();
    expect(cache.get('first')).toBe(picture);
    expect(cache.get('third')).toBe(picture);
  });
});
