import { createRouter } from '@solidjs/router';
import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { settle } from '@/test/settle';

import { useSettingsSearchParams } from '../useSettingsSearchParams';

let dispose: (() => void) | undefined;
let settings: ReturnType<typeof useSettingsSearchParams>;

const Probe = () => {
  settings = useSettingsSearchParams();
  return null;
};

// The real history of the window: the memory one drops the state closing relies on.
const mount = (url: string) => {
  window.history.replaceState(null, '', url);
  // The router reads the navigation entry, which the test environment does not provide.
  Object.defineProperty(performance, 'getEntriesByType', {
    configurable: true,
    value: () => [],
  });

  const Router = createRouter({ routes: [{ path: '/instances/:id' }] });
  dispose = render(
    () => <Router>{() => <Probe />}</Router>,
    document.createElement('div'),
  );
  settle();
};

const expectUrl = (url: string) =>
  vi.waitFor(() =>
    expect(window.location.pathname + window.location.search).toBe(url),
  );

afterEach(() => {
  dispose?.();
  dispose = undefined;
});

describe('useSettingsSearchParams', () => {
  it('should_keep_one_history_entry_and_step_back_on_close_when_opened_in_app', async () => {
    mount('/instances/a');
    const { length } = window.history;

    settings.open();
    await expectUrl('/instances/a?modal=settings&tab=appearance');
    settings.setParams({ tab: 'plugins' });
    await expectUrl('/instances/a?modal=settings&tab=plugins');
    expect(window.history).toHaveLength(length + 1);

    settings.close();
    await expectUrl('/instances/a');

    window.history.forward();
    await expectUrl('/instances/a?modal=settings&tab=plugins');
  });

  it('should_replace_the_url_on_close_after_a_deeplink', async () => {
    mount('/instances/a?modal=settings&tab=general&other=1');
    const { length } = window.history;

    settings.close();

    await expectUrl('/instances/a?other=1');
    expect(window.history).toHaveLength(length);
  });
});
