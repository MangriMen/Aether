import { createRoot, flush } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';

import { useProgressStore } from '../../model/progressStore';
import { useBuiltFraction } from '../useInstallFraction';

describe('useBuiltFraction', () => {
  const report = (fraction: number | null) => {
    const [, setStore] = useProgressStore();

    setStore((store) => {
      store.payloads['bar'] = {
        event: {
          type: 'minecraft_download',
          instanceId: 'one',
          instanceName: 'One',
        },
        progressBarId: 'bar',
        fraction,
        message: '',
        status: { type: 'running' },
      };
    });
    flush();
  };

  afterEach(() => {
    const [, setStore] = useProgressStore();

    setStore((store) => {
      delete store.payloads['bar'];
    });
    flush();
  });

  it('should_hold_what_was_built_when_the_count_jumps_back_or_is_not_known', () => {
    const { read, dispose } = createRoot((dispose) => ({
      read: useBuiltFraction(),
      dispose,
    }));

    report(0.6);
    expect(read('one')).toBeCloseTo(0.6);
    report(0.2);
    expect(read('one')).toBeCloseTo(0.6);
    report(null);
    expect(read('one')).toBeNull();

    dispose();
  });
});
