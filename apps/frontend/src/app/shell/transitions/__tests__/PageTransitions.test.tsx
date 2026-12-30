import {
  browserHistory,
  createRouter,
  useNavigate,
  type RouteSectionProps,
} from '@solidjs/router';
import { render } from '@solidjs/web';
import { For } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DISABLE_ANIMATIONS_ATTRIBUTE } from '@/shared/utils';
import { settle } from '@/test/settle';
import { waitUntil } from '@/test/waitUntil';

const os = vi.hoisted(() => ({ platform: 'windows' }));

vi.mock('@tauri-apps/plugin-os', () => ({ platform: () => os.platform }));

import { SidebarProvider } from '../../sidebar/SidebarProvider';
import { PageTransitions } from '../PageTransitions';
import { withPageTransitions } from '../withPageTransitions';

let dispose: (() => void) | undefined;
let isMotionReduced = false;
// The updates the browser has not asked for yet.
let updates: (() => void)[] = [];

const startViewTransition = vi.fn((update: () => void) => {
  updates.push(update);

  return {
    ready: Promise.resolve(),
    updateCallbackDone: Promise.resolve(),
    finished: new Promise<void>(() => {}),
    skipTransition: () => {},
  };
});

const runUpdates = () => {
  for (const update of updates.splice(0)) {
    update();
  }

  settle();
};

const Place = (props: { id: string; to?: string; parts: string[] }) => {
  const navigate = useNavigate();

  return (
    <div data-flight-scope={props.id}>
      <button onClick={() => void navigate(props.to ?? '/')}>
        <For each={props.parts}>{(part) => <span data-flight={part} />}</For>
      </button>
    </div>
  );
};

const mount = () => {
  window.history.replaceState(null, '', '/');
  // The router reads the navigation entry, which the test environment does not provide.
  Object.defineProperty(performance, 'getEntriesByType', {
    configurable: true,
    value: () => [],
  });

  const Router = createRouter({
    history: withPageTransitions(browserHistory()),
    routes: [
      {
        path: '/',
        component: () => (
          <main>
            <section>
              <Place id='a' to='/instances/a' parts={['island', 'title']} />
            </section>
            <article>
              <Place id='a' to='/instances/a' parts={['picture']} />
              <Place id='b' to='/instances/b' parts={['picture']} />
            </article>
          </main>
        ),
      },
      {
        path: '/instances/:id',
        component: (props: RouteSectionProps) => (
          <header>
            <Place id={props.params.id!} parts={['island', 'title']} />
          </header>
        ),
      },
    ],
  });

  const container = document.createElement('div');
  document.body.append(container);
  dispose = render(
    () => (
      <Router>
        {(props) => (
          <SidebarProvider>
            <nav>
              <Place id='a' to='/instances/a' parts={['picture']} />
            </nav>
            <div data-page=''>{props.children}</div>
            <PageTransitions />
          </SidebarProvider>
        )}
      </Router>
    ),
    container,
  );
  settle();

  return (selector: string) => {
    container.querySelector<HTMLButtonElement>(`${selector} button`)!.click();
    settle();
  };
};

const expectPage = (path: string) =>
  waitUntil(() => expect(window.location.pathname).toBe(path));

const transitionNames = () =>
  [...document.querySelectorAll<HTMLElement>('*')]
    .map((element) => element.style.viewTransitionName)
    .filter(Boolean);

beforeEach(() => {
  isMotionReduced = false;
  os.platform = 'windows';
  updates = [];
  startViewTransition.mockClear();
  document.startViewTransition =
    startViewTransition as unknown as Document['startViewTransition'];
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduced-motion') && isMotionReduced,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  // The test environment lays nothing out, and nothing would count as seen.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 10, 10),
  );
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  document.documentElement.removeAttribute(DISABLE_ANIMATIONS_ATTRIBUTE);
  Reflect.deleteProperty(document, 'startViewTransition');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('PageTransitions', () => {
  it('should change the page when there are no view transitions', async () => {
    Reflect.deleteProperty(document, 'startViewTransition');
    const press = mount();

    press('article');

    await expectPage('/instances/a');
    expect(startViewTransition).not.toHaveBeenCalled();
  });

  it.each([
    [
      'animations are off',
      () =>
        document.documentElement.setAttribute(
          DISABLE_ANIMATIONS_ATTRIBUTE,
          'true',
        ),
    ],
    ['the system asks for less motion', () => (isMotionReduced = true)],
    ['they hang the webview, as on Linux', () => (os.platform = 'linux')],
  ])('should start no transition when %s', async (_, forbid) => {
    const press = mount();
    forbid();

    press('article');

    await expectPage('/instances/a');
    expect(startViewTransition).not.toHaveBeenCalled();
  });

  it('should give each transition name to one element when the instance is in several places', async () => {
    const press = mount();

    press('nav');

    expect(transitionNames()).toEqual(['flight-picture']);
    runUpdates();
    await expectPage('/instances/a');
    expect(transitionNames()).toEqual(['flight-picture']);
    expect(document.querySelector('nav [style*="flight"]')).toBeNull();
  });

  it('should end on the last page asked for when pressed again mid-transition', async () => {
    const press = mount();

    press('article [data-flight-scope="a"]');
    press('article [data-flight-scope="b"]');
    runUpdates();

    await expectPage('/instances/b');
    expect(document.querySelector('header')).not.toBeNull();
  });

  it('should end on the last page asked for when pressed while Back is on its way', async () => {
    const press = mount();
    press('article');
    runUpdates();
    await expectPage('/instances/a');

    window.history.back();
    await waitUntil(() => expect(updates).toHaveLength(1));
    press('nav');
    runUpdates();

    await expectPage('/instances/a');
    expect(document.querySelector('header')).not.toBeNull();
  });
});
