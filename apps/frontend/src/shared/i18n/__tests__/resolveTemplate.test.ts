import { describe, expect, it } from 'vitest';

import { resolveTemplate } from '../resolveTemplate';

describe('resolveTemplate', () => {
  it('puts a value in as it is, `$` patterns included', () => {
    const name = "a $' $` $& $$ b";

    expect(resolveTemplate('<{{ name }}> runs', { name })).toBe(
      `<${name}> runs`,
    );
  });
});
