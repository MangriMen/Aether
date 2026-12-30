import { flush } from 'solid-js';
import { describe, expect, it } from 'vitest';

import { markGpuMissing } from '../gpuMissing';
import { isIslandStopped, islandPace, retryIsland } from '../islandPace';

/** Two motions with frames this far apart, as the protection needs to act. */
const move = (ms: number) => {
  islandPace.addMotion([ms, ms, ms, ms]);
  islandPace.addMotion([ms, ms, ms, ms]);
};

describe('islandPace without a GPU', () => {
  it('should_stop_only_what_stalls_and_let_it_try_again_on_a_retry', () => {
    markGpuMissing();
    flush();

    for (let i = 0; i < 5; i++) {
      move(80);
    }

    flush();
    expect(islandPace.getQuality()).toBeDefined();
    expect(isIslandStopped()).toBe(false);

    move(390);
    flush();

    expect(islandPace.getQuality()).toBeUndefined();
    expect(isIslandStopped()).toBe(true);

    retryIsland();
    flush();

    expect(islandPace.getQuality()).toBeDefined();
    expect(isIslandStopped()).toBe(false);
  });
});
