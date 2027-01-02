import { createSignal, flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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
  // Needs the context of a page, which these tests do without.
  ContentDependencyPreview: () => null,
  useContentItemActions: () => ({
    isInstalled: () => actions.isInstalled(),
    isInstalling: () => actions.isInstalling(),
    isPrefetching: () => actions.isPrefetching(),
    misfit: () => undefined,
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

    expect(button.getAttribute('aria-disabled')).toBe('true');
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
    expect(button.getAttribute('aria-disabled')).toBe('true');

    setIsInstalling(false);
    setIsInstalled(true);
    flush();

    expect(button.textContent).toContain('Installed');
    expect(button.getAttribute('aria-disabled')).toBe('true');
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
