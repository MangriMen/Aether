import { createSignal, flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ContentItem } from '@/features/content';

import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const actions = vi.hoisted(() => ({
  isInstalled: (): boolean => false,
  isInstalling: (): boolean => false,
  isPrefetching: (): boolean => false,
}));

vi.mock('@/features/content', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useContentItemActions: () => ({
    isInstalled: () => actions.isInstalled(),
    isInstalling: () => actions.isInstalling(),
    isPrefetching: () => actions.isPrefetching(),
    requestInstall: vi.fn(),
  }),
}));

import { ContentItemPageInfo } from '../ContentItemPageInfo';

const queryTest = setupQueryTest();

const item = { id: 'c1', name: 'First', contentType: 'mod' } as ContentItem;

// The only button: the link to the browser is an anchor. It shows once the texts load.
const installButton = async (container: HTMLElement) => {
  await waitUntil(() =>
    expect(container.querySelector('button')).not.toBeNull(),
  );

  return container.querySelector('button')!;
};

beforeEach(() => {
  actions.isInstalled = () => false;
  actions.isInstalling = () => false;
  actions.isPrefetching = () => false;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ContentItemPageInfo', () => {
  it('should_keep_install_busy_while_compatibility_is_checked', async () => {
    const [isPrefetching, setIsPrefetching] = createSignal(false);
    actions.isPrefetching = isPrefetching;

    const { container } = queryTest.mount(() => (
      <ContentItemPageInfo item={item} />
    ));

    const button = await installButton(container);
    expect(button.disabled).toBe(false);

    setIsPrefetching(true);
    flush();

    expect(button.disabled).toBe(true);
    queryTest.expectNothingLeaked();
  });

  it('should_say_on_the_button_what_the_install_is_doing', async () => {
    const [isInstalling, setIsInstalling] = createSignal(true);
    const [isInstalled, setIsInstalled] = createSignal(false);
    actions.isInstalling = isInstalling;
    actions.isInstalled = isInstalled;

    const { container } = queryTest.mount(() => (
      <ContentItemPageInfo item={item} />
    ));

    const button = await installButton(container);
    expect(button.textContent).toContain('Installing');
    expect(button.disabled).toBe(true);

    setIsInstalling(false);
    setIsInstalled(true);
    flush();

    expect(button.textContent).toContain('Installed');
    expect(button.disabled).toBe(true);
    queryTest.expectNothingLeaked();
  });

  it('should_not_offer_to_install_a_project_that_did_not_load', async () => {
    const { container } = queryTest.mount(() => (
      <ContentItemPageInfo item={undefined} />
    ));

    expect((await installButton(container)).disabled).toBe(true);
    queryTest.expectNothingLeaked();
  });
});
