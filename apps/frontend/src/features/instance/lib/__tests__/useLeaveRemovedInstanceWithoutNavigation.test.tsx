import { createRouter, useNavigate } from '@solidjs/router';
import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { settle } from '@/test/settle';

import {
  markInstanceRemoved,
  unmarkInstanceRemoved,
} from '../../model/removedInstances';
import { useLeaveRemovedInstance } from '../useLeaveRemovedInstance';

// jsdom has no Navigation API, as WebKitGTK 2.50 has none.

let dispose: (() => void) | undefined;

const mount = () => {
  // The router reads the navigation entry, which the test environment does not provide.
  Object.defineProperty(performance, 'getEntriesByType', {
    configurable: true,
    value: () => [],
  });

  let navigate!: ReturnType<typeof useNavigate>;
  let leave!: ReturnType<typeof useLeaveRemovedInstance>;

  const Probe = () => {
    navigate = useNavigate();
    leave = useLeaveRemovedInstance();

    return null;
  };

  const Router = createRouter({
    routes: [
      { path: '/' },
      { path: '/content' },
      { path: '/logs' },
      { path: '/instances/:id' },
    ],
  });
  const container = document.createElement('div');
  dispose = render(() => <Router>{() => <Probe />}</Router>, container);
  settle();

  const arrive = (path: string) =>
    vi.waitFor(() => expect(window.location.pathname).toBe(path));

  return {
    arrive,
    open: async (...paths: string[]) => {
      for (const path of paths) {
        navigate(path);
        await arrive(path);
      }
    },
    go: async (delta: number, path: string) => {
      window.history.go(delta);
      await arrive(path);
    },
    leave: (toHome: boolean) => leave(toHome),
  };
};

afterEach(() => {
  dispose?.();
  dispose = undefined;
  unmarkInstanceRemoved('a');
});

describe('useLeaveRemovedInstance without the Navigation API', () => {
  it('should_leave_for_the_home_page_behind_with_no_second_one', async () => {
    const app = mount();
    await app.open('/content', '/', '/instances/a');
    markInstanceRemoved('a');

    app.leave(true);
    await app.arrive('/');
    await app.go(-1, '/content');

    expect(window.location.pathname).toBe('/content');
  });

  it('should_replace_the_page_when_no_home_is_behind', async () => {
    const app = mount();
    await app.open('/content', '/instances/a');
    markInstanceRemoved('a');

    app.leave(true);
    await app.arrive('/');
    await app.go(-1, '/content');

    expect(window.location.pathname).toBe('/content');
  });

  it('should_pass_the_page_of_a_removed_one_on_the_way_back', async () => {
    const app = mount();
    await app.open('/content', '/', '/instances/a', '/logs');
    markInstanceRemoved('a');
    await app.go(-1, '/instances/a');

    app.leave(false);

    await app.arrive('/');
    await app.go(-1, '/content');

    expect(window.location.pathname).toBe('/content');
  });

  it('should_pass_the_page_of_a_removed_one_on_the_way_forward', async () => {
    const app = mount();
    await app.open('/content', '/instances/a', '/logs');
    await app.go(-2, '/content');
    markInstanceRemoved('a');
    await app.go(1, '/instances/a');

    app.leave(false);
    await app.arrive('/logs');

    expect(window.location.pathname).toBe('/logs');
  });
});
