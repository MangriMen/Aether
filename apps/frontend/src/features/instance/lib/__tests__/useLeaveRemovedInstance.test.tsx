import { createRouter, useNavigate } from '@solidjs/router';
import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { settle } from '@/test/settle';

import {
  findEntryToStepTo,
  markInstanceRemoved,
  unmarkInstanceRemoved,
} from '../../model/removedInstances';
import { useLeaveRemovedInstance } from '../useLeaveRemovedInstance';

/** The Navigation API, which jsdom does not have, over the real history of the window. */
const fakeNavigation = () => {
  const urls = [window.location.href];
  let index = 0;
  const go = window.history.go.bind(window.history);
  const push = window.history.pushState.bind(window.history);
  const replace = window.history.replaceState.bind(window.history);

  vi.spyOn(window.history, 'pushState').mockImplementation((...args) => {
    push(...args);
    urls.splice(++index, Infinity, window.location.href);
  });
  vi.spyOn(window.history, 'replaceState').mockImplementation((...args) => {
    replace(...args);
    urls[index] = window.location.href;
  });
  vi.spyOn(window.history, 'go').mockImplementation((delta = 0) => {
    index += delta;
    go(delta);
  });

  vi.stubGlobal('navigation', {
    get currentEntry() {
      return { index };
    },
    entries: () => urls.map((url) => ({ url })),
  });

  return () => urls.slice(0, index + 1).map((url) => new URL(url).pathname);
};

let dispose: (() => void) | undefined;

const mount = (paths: string[]) => {
  window.history.replaceState(null, '', paths[0]);
  // The router reads the navigation entry, which the test environment does not provide.
  Object.defineProperty(performance, 'getEntriesByType', {
    configurable: true,
    value: () => [],
  });
  const behind = fakeNavigation();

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
      { path: '/instances/:id' },
      { path: '/instance-settings/:id' },
    ],
  });
  const container = document.createElement('div');
  dispose = render(() => <Router>{() => <Probe />}</Router>, container);
  settle();

  const open = async (path: string) => {
    navigate(path);
    await vi.waitFor(() => expect(window.location.pathname).toBe(path));
  };

  return {
    behind,
    open,
    leave: (toHome: boolean) => leave(toHome),
    openAll: async () => {
      for (const path of paths.slice(1)) {
        await open(path);
      }
    },
  };
};

afterEach(() => {
  dispose?.();
  dispose = undefined;
  unmarkInstanceRemoved('a');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('useLeaveRemovedInstance', () => {
  it.each([
    [['/', '/instances/a'], ['/']],
    [['/', '/instances/a', '/instance-settings/a'], ['/']],
    [['/', '/instance-settings/a'], ['/']],
    [
      ['/content', '/instances/a'],
      ['/content', '/'],
    ],
  ])(
    'should_leave_%j_with_no_second_home_and_no_page_of_the_removed_one',
    async (paths, expected) => {
      const app = mount(paths);
      await app.openAll();
      markInstanceRemoved('a');

      app.leave(true);

      await vi.waitFor(() => expect(app.behind()).toEqual(expected));
      await vi.waitFor(() => expect(window.location.pathname).toBe('/'));
    },
  );

  it('should_pass_the_page_of_a_removed_one_on_the_way_forward', () => {
    markInstanceRemoved('a');
    const entries = ['/', '/instances/a', '/content'].map(
      (path) => new URL(path, window.location.origin),
    );

    expect(findEntryToStepTo(entries, 1, 'forward')).toBe(2);
  });

  it('should_pass_the_content_catalog_of_a_removed_one_on_the_way_home', () => {
    markInstanceRemoved('a');
    const entries = [
      '/',
      '/instances/a',
      '/content?instance=a',
      '/instances/a',
      '/instance-settings/a',
    ].map((path) => new URL(path, window.location.origin));

    expect(findEntryToStepTo(entries, 4, 'home')).toBe(0);
  });

  it('should_pass_the_page_of_a_removed_one_on_the_way_back', async () => {
    const app = mount(['/content', '/', '/instances/a', '/']);
    await app.openAll();
    markInstanceRemoved('a');
    window.history.go(-1);
    await vi.waitFor(() =>
      expect(window.location.pathname).toBe('/instances/a'),
    );

    app.leave(false);

    await vi.waitFor(() => expect(window.location.pathname).toBe('/content'));
  });
});
