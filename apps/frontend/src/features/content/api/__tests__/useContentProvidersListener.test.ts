import { QueryClient, QueryObserver } from '@tanstack/solid-query';
import { createRoot } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { waitUntil } from '@/test/waitUntil';

const mocks = vi.hoisted(() => ({
  deliver: undefined as ((e: { payload: unknown }) => void) | undefined,
  client: undefined as unknown,
  ready: undefined as ((isReady: boolean) => void) | undefined,
}));

vi.mock('@tanstack/solid-query', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useQueryClient: () => mocks.client,
}));
vi.mock('@/platform/ipc', () => ({
  pluginsEvents: { pluginEventDto: {} },
  useReadyEventListener: (_: unknown, cb: typeof mocks.deliver) => {
    mocks.deliver = cb;
    return new Promise<boolean>((resolve) => (mocks.ready = resolve));
  },
}));

import { contentKeys } from '../contentQueryKeys';
import { useContentProvidersListener } from '../useContentProvidersListener';

let client: QueryClient;

/** A query on screen, whose reads are answered by hand. */
const watch = (queryKey: readonly unknown[]) => {
  const answers: ((value: string) => void)[] = [];
  const observer = new QueryObserver(client, {
    queryKey,
    queryFn: () => new Promise<string>((resolve) => answers.push(resolve)),
  });
  observer.subscribe(() => {});

  return { answers, data: () => observer.getCurrentResult().data };
};

beforeEach(() => {
  client = new QueryClient();
  mocks.client = client;
  createRoot(() => useContentProvidersListener());
});

describe('useContentProvidersListener', () => {
  it.each(['edit', 'sync'])(
    'should_read_the_providers_again_after_a_plugin_%s',
    async (type) => {
      const providers = watch(contentKeys.providers());
      const search = watch([...contentKeys.providers(), 'plugin', 'provider']);
      providers.answers[0]!('old');
      search.answers[0]!('found');
      await waitUntil(() => expect(providers.data()).toBe('old'));

      mocks.deliver!({ payload: { type } });

      await waitUntil(() => expect(providers.answers).toHaveLength(2));
      expect(search.answers).toHaveLength(1);
    },
  );

  it('should_read_the_providers_again_once_the_listener_is_there', async () => {
    const providers = watch(contentKeys.providers());
    providers.answers[0]!('old');
    await waitUntil(() => expect(providers.data()).toBe('old'));

    mocks.ready!(true);

    await waitUntil(() => expect(providers.answers).toHaveLength(2));
  });

  it('should_not_keep_an_answer_asked_for_before_the_change', async () => {
    const providers = watch(contentKeys.providers());

    mocks.deliver!({ payload: { type: 'edit' } });

    await waitUntil(() => expect(providers.answers).toHaveLength(2));
    providers.answers[1]!('new');
    providers.answers[0]!('old');
    await waitUntil(() => expect(providers.data()).toBe('new'));
  });

  it('should_leave_the_providers_alone_on_a_command_approval', async () => {
    const providers = watch(contentKeys.providers());
    providers.answers[0]!('old');
    await waitUntil(() => expect(providers.data()).toBe('old'));

    mocks.deliver!({ payload: { type: 'command_approval_requested' } });
    // A read the approval had started would be a third one after the edit's.
    mocks.deliver!({ payload: { type: 'edit' } });

    await waitUntil(() => expect(providers.answers).toHaveLength(2));
  });
});
