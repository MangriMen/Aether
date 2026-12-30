import type { ComponentProps } from '@solidjs/web';

import { createRouter, memoryHistory, useNavigate } from '@solidjs/router';
import { createSignal, flush } from 'solid-js';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';

import { Dialog } from '@/shared/ui-kit';
import { button } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const accounts = vi.hoisted(() => ({ fails: false }));
vi.mock('@/features/account', () => ({
  AccountSelectButton: (props: ComponentProps<'button'>) => {
    if (accounts.fails) {
      throw new Error('accounts failed');
    }

    return <button aria-label='Account' class={props.class} />;
  },
}));
vi.mock('@/features/progress', () => ({
  useInstallFraction: () => () => null,
}));

vi.mock('@/features/instance-recent', () => ({
  RecentInstances: () => null,
}));
vi.mock('@/features/update', () => ({
  UpdateBadge: () => null,
  useAvailableUpdate: () => ({ isUpdateAvailable: () => false }),
}));

import { AppSidebar } from '../AppSidebar';
import { SIDEBAR_EXPANDED_KEY, SidebarProvider } from '../SidebarProvider';
import { SidebarToggle } from '../SidebarToggle';

const { mount, unmountAll } = setupQueryTest();

const EXPAND = 'Expand sidebar';
const COLLAPSE = 'Collapse sidebar';

let width = 1024;
let listeners: (() => void)[] = [];
let navigate: ReturnType<typeof useNavigate>;
let setDialogOpen: (open: boolean) => void;

// jsdom has no media queries: these answer by the two the sidebar asks.
const stubWindowWidth = () =>
  vi.stubGlobal('matchMedia', (query: string) => {
    const [, side, limit] = /\((min|max)-width: (\d+)px\)/.exec(query)!;
    const matches = () =>
      side === 'min' ? width >= Number(limit) : width <= Number(limit);

    return {
      get matches() {
        return matches();
      },
      addEventListener: (
        _: string,
        listener: (event: { matches: boolean }) => void,
      ) => listeners.push(() => listener({ matches: matches() })),
      removeEventListener: vi.fn(),
    };
  });

const resize = (next: number) => {
  width = next;
  listeners.forEach((listener) => listener());
  flush();
};

const render = (path = '/') => {
  const Router = createRouter({
    history: memoryHistory(path),
    routes: ['/', '/content', '/content/:id'].map((route) => ({
      path: route,
      component: () => <div data-testid='page' />,
    })),
  });

  const [isDialogOpen, setIsDialogOpen] = createSignal(false);
  setDialogOpen = setIsDialogOpen;

  const { container } = mount(() => (
    <Router>
      {(props) => {
        navigate = useNavigate();

        return (
          <SidebarProvider>
            <SidebarToggle />
            <AppSidebar />
            <Dialog open={isDialogOpen()} />
            {props.children}
          </SidebarProvider>
        );
      }}
    </Router>
  ));

  return container;
};

const isExpanded = (container: HTMLElement) =>
  button(container, COLLAPSE)?.getAttribute('aria-expanded') === 'true';

const press = (init: KeyboardEventInit, target: EventTarget = window) => {
  target.dispatchEvent(
    new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      ...init,
    }),
  );
  flush();
};

const pressShortcut = () => press({ code: 'KeyB', ctrlKey: true });

const click = (element: HTMLElement) => {
  element.click();
  flush();
};

const pointerDown = (target: Element) => {
  target.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  flush();
};

beforeEach(() => {
  width = 1024;
  listeners = [];
  localStorage.clear();
  stubWindowWidth();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Sidebar', () => {
  it('should_stay_when_the_accounts_fail', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    accounts.fails = true;
    onTestFinished(() => {
      accounts.fails = false;
      vi.restoreAllMocks();
    });

    const container = render();

    expect(button(container, 'Account')).toBeUndefined();
    expect(button(container, 'Home')).not.toBeUndefined();
  });

  it('should_be_expanded_by_default_only_on_a_wide_window', () => {
    const container = render();
    expect(isExpanded(container)).toBe(false);

    resize(1500);
    expect(isExpanded(container)).toBe(true);
  });

  it('should_keep_the_choice_over_the_width_and_a_restart', () => {
    width = 1600;
    click(button(render(), COLLAPSE)!);
    unmountAll();
    document.body.innerHTML = '';

    const container = render();
    expect(isExpanded(container)).toBe(false);

    resize(1024);
    resize(1600);
    expect(isExpanded(container)).toBe(false);
  });

  it('should_toggle_by_ctrl_b_but_not_under_a_dialog', () => {
    const container = render();

    pressShortcut();
    expect(isExpanded(container)).toBe(true);

    setDialogOpen(true);
    flush();
    pressShortcut();
    expect(isExpanded(container)).toBe(true);

    setDialogOpen(false);
    flush();
    pressShortcut();
    expect(isExpanded(container)).toBe(false);
  });

  it('should_not_keep_the_sidebar_opened_over_the_page', () => {
    width = 768;
    const container = render();

    click(button(container, EXPAND)!);

    expect(isExpanded(container)).toBe(true);
    expect(localStorage.getItem(SIDEBAR_EXPANDED_KEY)).toBeNull();
  });

  it('should_close_over_the_page_on_escape_and_return_the_focus', () => {
    width = 768;
    const container = render();
    click(button(container, EXPAND)!);
    const home = button(container, 'Home')!;
    home.focus();

    press({ key: 'Escape' }, home);

    expect(isExpanded(container)).toBe(false);
    expect(document.activeElement).toBe(button(container, EXPAND));
  });

  it('should_close_over_the_page_on_a_press_outside_it_only', () => {
    width = 768;
    const container = render();
    click(button(container, EXPAND)!);

    pointerDown(button(container, 'Home')!);
    expect(isExpanded(container)).toBe(true);

    const titleBar = document.body.appendChild(document.createElement('div'));
    titleBar.setAttribute('data-tauri-drag-region', '');
    pointerDown(titleBar);
    expect(isExpanded(container)).toBe(true);

    pointerDown(container.querySelector('[data-testid="page"]')!);
    expect(isExpanded(container)).toBe(false);
  });

  it('should_stay_open_on_a_press_that_a_modal_menu_takes', () => {
    width = 768;
    const container = render();
    click(button(container, EXPAND)!);
    // What a modal layer does, so that the press lands on the root of the page.
    document.body.style.pointerEvents = 'none';

    pointerDown(document.documentElement);

    expect(isExpanded(container)).toBe(true);
    document.body.style.pointerEvents = '';
  });

  it('should_close_over_the_page_on_leaving_it', async () => {
    width = 768;
    const container = render();
    click(button(container, EXPAND)!);

    navigate('/content');

    await waitUntil(() => expect(isExpanded(container)).toBe(false));
  });

  it('should_close_over_the_page_on_choosing_the_page_already_shown', () => {
    width = 768;
    const container = render();
    click(button(container, EXPAND)!);

    click(button(container, 'Home')!);

    expect(isExpanded(container)).toBe(false);
  });

  it('should_mark_the_current_page_and_name_its_buttons_in_both_views', () => {
    const container = render('/content/sodium');
    const current = () =>
      [...container.querySelectorAll('[aria-current="page"]')].map((element) =>
        element.getAttribute('aria-label'),
      );
    const names = () =>
      [...container.querySelectorAll('nav button')].map((element) =>
        element.getAttribute('aria-label'),
      );

    const collapsed = names();
    expect(current()).toEqual(['Content']);
    expect(collapsed).not.toContain(null);

    pressShortcut();

    expect(current()).toEqual(['Content']);
    expect(names()).toEqual(collapsed);
  });
});
