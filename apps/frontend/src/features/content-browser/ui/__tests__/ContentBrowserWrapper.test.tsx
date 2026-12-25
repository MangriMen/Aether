import type { RouteSectionProps } from '@solidjs/router';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ContentContextType } from '@/features/content';

import { setupQueryTest } from '@/test/queryTest';

const instance = vi.hoisted(() => ({
  data: undefined as { loader: string } | undefined,
  isNotFound: false,
  isFailed: false,
}));

vi.mock('@/features/instance', () => ({
  useInstance: () => ({
    data: () => instance.data,
    isNotFound: () => instance.isNotFound,
    isFailed: () => instance.isFailed,
  }),
}));

vi.mock('@/features/content', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useContentProviders: () => ({
    data: () => [],
    isLoading: () => false,
    isFailed: () => false,
  }),
}));

vi.mock('../ContentBrowser', () => ({
  ContentBrowser: (props: { isLoading?: boolean }) => (
    <div data-testid='catalog'>{props.isLoading ? 'loading' : 'ready'}</div>
  ),
}));

import { ContentContext } from '@/features/content';

import { ContentBrowserWrapper } from '../ContentBrowserWrapper';

const queryTest = setupQueryTest();

const mount = (instanceId?: string) =>
  queryTest.mount(() => (
    <ContentContext
      value={[{ instanceId }, {}] as unknown as ContentContextType}
    >
      <ContentBrowserWrapper {...({} as RouteSectionProps)} />
    </ContentContext>
  ));

const catalog = (container: HTMLElement) =>
  container.querySelector('[data-testid=catalog]')?.textContent;

beforeEach(() => {
  instance.data = undefined;
  instance.isNotFound = false;
  instance.isFailed = false;
});

describe('ContentBrowserWrapper', () => {
  it('should_show_the_general_catalog_without_an_instance', () => {
    const { container } = mount();

    expect(catalog(container)).toBe('ready');
  });

  it('should_wait_for_the_instance_of_its_catalog', () => {
    const { container } = mount('inst');

    expect(catalog(container)).toBe('loading');
  });

  it.each(['isNotFound', 'isFailed'] as const)(
    'should_show_no_catalog_when_the_instance_%s',
    (state) => {
      instance[state] = true;

      const { container } = mount('inst');

      expect(catalog(container)).toBeUndefined();
    },
  );
});
