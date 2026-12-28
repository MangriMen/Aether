import { createRouter, useLocation, useNavigate } from '@solidjs/router';
import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { OPENED_IN_APP_STATE } from '@/shared/dialogs';
import { settle } from '@/test/settle';

import { useContentPageSearchParams } from '../useContentPageSearchParams';

let dispose: (() => void) | undefined;
let setParams: ReturnType<typeof useContentPageSearchParams>[1];
let navigate: ReturnType<typeof useNavigate>;
let location: ReturnType<typeof useLocation>;

const Probe = () => {
  [, setParams] = useContentPageSearchParams();
  navigate = useNavigate();
  location = useLocation();
  return null;
};

afterEach(() => {
  dispose?.();
  dispose = undefined;
});

const mount = () => {
  window.history.replaceState(null, '', '/content');
  // The router reads the navigation entry, which the test environment does not provide.
  Object.defineProperty(performance, 'getEntriesByType', {
    configurable: true,
    value: () => [],
  });
  const Router = createRouter({ routes: [{ path: '/content' }] });
  dispose = render(
    () => <Router>{() => <Probe />}</Router>,
    document.createElement('div'),
  );
  settle();
};

describe('useContentPageSearchParams', () => {
  it('should_write_over_the_entry_when_asked_to_replace_it', async () => {
    mount();
    navigate('/content?plugin=a&capability=b');
    await vi.waitFor(() =>
      expect(window.location.search).toContain('plugin=a'),
    );
    const { length } = window.history;

    setParams(
      {
        instanceId: undefined,
        providerId: { pluginId: 'a', capabilityId: 'b' },
        query: 'sodium',
      },
      { replace: true },
    );

    await vi.waitFor(() => expect(window.location.search).toContain('sodium'));
    expect(window.history).toHaveLength(length);
  });

  it('should_keep_the_entry_and_its_state_when_written_under_a_dialog', async () => {
    mount();

    // With a provider in the address, only the dialog is a reason to replace.
    navigate('/content?plugin=a&capability=b&modal=settings', {
      state: OPENED_IN_APP_STATE,
    });
    await vi.waitFor(() =>
      expect(window.location.search).toContain('modal=settings'),
    );
    const { length } = window.history;

    setParams({
      instanceId: undefined,
      providerId: { pluginId: 'c', capabilityId: 'd' },
    });

    await vi.waitFor(() =>
      expect(window.location.search).toContain('plugin=c'),
    );
    expect(window.history).toHaveLength(length);
    expect(location.state).toEqual(OPENED_IN_APP_STATE);
  });
});
