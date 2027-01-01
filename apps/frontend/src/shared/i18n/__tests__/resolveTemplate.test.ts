import * as i18n from '@solid-primitives/i18n';
import { describe, expect, it } from 'vitest';

// The values are often text others wrote (names, paths), so they are shown as they are.
describe('resolveTemplate', () => {
  it('puts a value in as it is, `$` patterns included', () => {
    const name = "a $' $` $& $$ b";

    expect(i18n.resolveTemplate('<{{ name }}> runs', { name })).toBe(
      `<${name}> runs`,
    );
  });
});
