import { describe, expect, it } from 'vitest';

import { getInstanceState } from '../instanceState';

describe('getInstanceState', () => {
  it('should_name_an_install_over_the_launch_that_started_it', () => {
    const launching = { isRunning: false, isLaunching: true };

    expect(getInstanceState('installing', launching)).toBe('installing');
    expect(getInstanceState('installed', launching)).toBe('launching');
    expect(getInstanceState('installed', { isRunning: true })).toBe('running');
    expect(getInstanceState('not_installed', undefined)).toBe('notInstalled');
    expect(getInstanceState('installed', undefined)).toBeUndefined();
  });
});
