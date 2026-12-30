import { describe, expect, it } from 'vitest';

import { getWorldState } from '../worldState';

describe('getWorldState', () => {
  it.each([
    ['installed', false, 'ready'],
    [undefined, false, 'ready'],
    ['not_installed', false, 'absent'],
    ['installing', false, 'installing'],
    ['pack_installing', false, 'installing'],
    ['installed', true, 'broken'],
    [undefined, true, 'broken'],
  ] as const)(
    'should_show_the_world_of_stage_%s_broken_%s_as_%s',
    (stage, isBroken, state) => {
      expect(getWorldState(stage, isBroken)).toBe(state);
    },
  );
});
