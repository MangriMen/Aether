import {
  browserHistory,
  createRouter,
  useNavigate,
  type RouteSectionProps,
} from '@solidjs/router';
import { render } from '@solidjs/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { settle } from '@/test/settle';
import { waitUntil } from '@/test/waitUntil';

import { useScrollMemory } from '../useScrollMemory';

const VIEW_HEIGHT = 100;

let dispose: (() => void) | undefined;
let contentHeight = 1000;

const Home = () => {
  const { ref } = useScrollMemory();

  return <div ref={ref} data-list='' />;
};

const mount = () => {
  window.history.replaceState(null, '', '/');
  // The router reads the navigation entry, which the test environment does not provide.
  Object.defineProperty(performance, 'getEntriesByType', {
    configurable: true,
    value: () => [],
  });

  let go: ReturnType<typeof useNavigate>;

  const Root = (props: RouteSectionProps) => {
    go = useNavigate();
    return <>{props.children}</>;
  };

  const Router = createRouter({
    history: browserHistory(),
    routes: [
      { path: '/', component: Home },
      { path: '/other', component: () => <p>other</p> },
    ],
  });

  const container = document.createElement('div');
  document.body.append(container);
  dispose = render(
    () => <Router>{(props) => <Root {...props} />}</Router>,
    container,
  );
  settle();

  const list = () => container.querySelector<HTMLElement>('[data-list]')!;

  return {
    list,
    scroll: (top: number) => {
      list().scrollTop = top;
      list().dispatchEvent(new Event('scroll'));
    },
    open: async (path: string) => {
      void go(path);
      await waitUntil(() => expect(!!list()).toBe(path === '/'));
    },
    back: async () => {
      window.history.back();
      await waitUntil(() => expect(list()).toBeTruthy());
    },
  };
};

beforeEach(() => {
  contentHeight = 1000;
  // The test environment lays nothing out and scrolls nothing.
  const tops = new WeakMap<Element, number>();
  vi.spyOn(Element.prototype, 'scrollTop', 'get').mockImplementation(function (
    this: Element,
  ) {
    return tops.get(this) ?? 0;
  });
  vi.spyOn(Element.prototype, 'scrollTop', 'set').mockImplementation(function (
    this: Element,
    top: number,
  ) {
    tops.set(this, top);
  });
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(
    () => contentHeight,
  );
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(
    VIEW_HEIGHT,
  );
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('useScrollMemory', () => {
  it('should return to the same place on Back', async () => {
    const page = mount();
    page.scroll(400);

    await page.open('/other');
    await page.back();

    await waitUntil(() => expect(page.list().scrollTop).toBe(400));
  });

  it('should start at the top when the page is opened anew', async () => {
    const page = mount();
    page.scroll(400);

    await page.open('/other');
    await page.open('/');

    expect(page.list().scrollTop).toBe(0);
  });

  it('should go no further than a list that has become shorter', async () => {
    const page = mount();
    page.scroll(400);

    await page.open('/other');
    contentHeight = 250;
    await page.back();

    await waitUntil(() =>
      expect(page.list().scrollTop).toBe(250 - VIEW_HEIGHT),
    );
  });
});
