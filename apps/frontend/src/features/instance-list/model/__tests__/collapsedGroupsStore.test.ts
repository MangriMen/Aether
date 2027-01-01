import { describe, expect, it } from 'vitest';

import { parseCollapsed } from '../collapsedGroupsStore';

describe('parseCollapsed', () => {
  it.each([
    { stored: '["custom:a","others:"]', keys: ['custom:a', 'others:'] },
    { stored: '["broken:",1,null,{}]', keys: ['broken:'] },
    { stored: '{"custom:a":true}', keys: [] },
    { stored: 'not json', keys: [] },
  ])('should_keep_only_the_keys_when_stored_is_$stored', ({ stored, keys }) => {
    expect(parseCollapsed(stored)).toEqual(keys);
  });
});
