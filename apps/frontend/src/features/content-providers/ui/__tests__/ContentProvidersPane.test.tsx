import { describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import {
  alert,
  deferredCalls,
  retryButton,
  setupQueryTest,
} from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  listContentProviders: vi.fn<() => Promise<unknown>>(),
  get: vi.fn<() => Promise<unknown>>(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceCommands: {
      ...original.instanceCommands,
      listContentProviders: commands.listContentProviders,
    },
    settingsCommands: { ...original.settingsCommands, get: commands.get },
  };
});

vi.mock('../ContentProvidersView', () => ({
  ContentProvidersView: () => <div data-testid='view' />,
}));

import { ContentProvidersPane } from '../ContentProvidersPane';

const providers = deferredCalls(commands.listContentProviders);
const settings = deferredCalls(commands.get);
const queryTest = setupQueryTest();

const mount = () => queryTest.mount(() => <ContentProvidersPane />).container;

const status = (container: HTMLElement) =>
  container.querySelector('[role="status"]');

const view = (container: HTMLElement) =>
  container.querySelector('[data-testid="view"]');

describe('ContentProvidersPane', () => {
  it('should_show_the_view_when_both_answers_have_arrived', async () => {
    const container = mount();

    expect(status(container)).not.toBeNull();

    await providers.answer(0, []);
    await settings.answer(0, { platformProviders: {} });
    await waitUntil(() => expect(view(container)).not.toBeNull());

    expect(status(container)).toBeNull();
    queryTest.expectNothingLeaked();
  });

  it('should_keep_the_view_while_the_answers_are_refetched', async () => {
    const { container, client } = queryTest.mount(() => (
      <ContentProvidersPane />
    ));

    await providers.answer(0, []);
    await settings.answer(0, { platformProviders: {} });
    await waitUntil(() => expect(view(container)).not.toBeNull());

    const refetch = client.refetchQueries();

    await waitUntil(() => expect(client.isFetching()).toBe(2));

    expect(view(container)).not.toBeNull();
    expect(status(container)).toBeNull();

    await providers.answer(1, []);
    await settings.answer(1, { platformProviders: {} });
    await refetch;

    queryTest.expectNothingLeaked();
  });

  it('should_keep_the_view_when_a_refetch_fails', async () => {
    const { container, client } = queryTest.mount(() => (
      <ContentProvidersPane />
    ));

    await providers.answer(0, []);
    await settings.answer(0, { platformProviders: {} });
    await waitUntil(() => expect(view(container)).not.toBeNull());

    const refetch = client.refetchQueries();

    await providers.fail(1);
    await settings.fail(1);
    await refetch;
    await waitUntil(() => expect(client.isFetching()).toBe(0));

    expect(view(container)).not.toBeNull();
    expect(alert(container)).toBeNull();
    queryTest.expectNothingLeaked();
  });

  it('should_show_the_failure_when_the_providers_cannot_be_listed', async () => {
    const container = mount();

    await providers.fail(0);
    await waitUntil(() => expect(alert(container)).not.toBeNull());

    expect(view(container)).toBeNull();

    await settings.answer(0, { platformProviders: {} });
    retryButton(container).click();
    await providers.answer(1, []);
    await waitUntil(() => expect(view(container)).not.toBeNull());

    expect(settings.count).toBe(1);
    queryTest.expectNothingLeaked();
  });
});
