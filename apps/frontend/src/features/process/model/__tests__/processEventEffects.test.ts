import { describe, expect, it } from 'vitest';

import type { ProcessEvent } from '../processEvent';

import { getRunningState } from '../processEventEffects';

const event = (kind: ProcessEvent['event']): ProcessEvent =>
  ({ event: kind }) as ProcessEvent;

describe('getRunningState', () => {
  it.each([
    ['launched', true],
    ['adopted', true],
    ['finished', false],
    ['post_exit_hook_failed', undefined],
  ] as const)('should_read_%s_as_running_%s', (kind, isRunning) => {
    expect(getRunningState(event(kind))).toBe(isRunning);
  });
});
