import { render } from '@solidjs/web';
import { flush, type Accessor } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';

import { useDeveloperMode } from '../../model/developerMode';
import { DeveloperModeProvider } from '../../ui/DeveloperModeProvider';
import { useDeveloperModeCounter } from '../useDeveloperModeCounter';

type Mounted = {
  dispose: () => void;
  isDeveloperMode: Accessor<boolean>;
  count: Accessor<number>;
  increase: () => void;
};

const mount = (): Mounted => {
  let mounted: Omit<Mounted, 'dispose'> | undefined;

  const Probe = () => {
    const [isDeveloperMode] = useDeveloperMode();
    const [count, increase] = useDeveloperModeCounter();
    mounted = { isDeveloperMode, count, increase };
    return null;
  };

  // Rendered for real: the provider creates its children only when mounted
  const dispose = render(
    () => (
      <DeveloperModeProvider>
        <Probe />
      </DeveloperModeProvider>
    ),
    document.createElement('div'),
  );
  flush();

  return { ...mounted!, dispose };
};

describe('useDeveloperModeCounter', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('should toggle developer mode and reset the count when it is increased five times', () => {
    const { dispose, isDeveloperMode, count, increase } = mount();

    for (let i = 0; i < 4; i++) {
      increase();
      flush();
    }

    expect(count()).toBe(4);
    expect(isDeveloperMode()).toBe(false);

    increase();
    flush();
    expect(isDeveloperMode()).toBe(true);
    expect(count()).toBe(0);

    dispose();
  });

  it('should keep developer mode in each provider apart', () => {
    const first = mount();
    const second = mount();

    for (let i = 0; i < 5; i++) {
      first.increase();
      flush();
    }

    expect(first.isDeveloperMode()).toBe(true);
    expect(second.isDeveloperMode()).toBe(false);

    first.dispose();
    second.dispose();
  });
});
