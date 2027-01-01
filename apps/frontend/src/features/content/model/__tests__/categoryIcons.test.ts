import { describe, expect, it } from 'vitest';

import { getCategoryIcon } from '../categoryIcons';

describe('getCategoryIcon', () => {
  it.each(['a-category-of-another-source', 'constructor'])(
    'should_give_no_icon_when_the_id_is_%s',
    (category) => {
      expect(getCategoryIcon(category)).toBeUndefined();
    },
  );
});
