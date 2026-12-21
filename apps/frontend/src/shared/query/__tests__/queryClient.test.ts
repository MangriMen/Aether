import { MutationObserver, onlineManager } from '@tanstack/solid-query';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createQueryClient } from '../queryClient';

describe('createQueryClient', () => {
  beforeEach(() => {
    onlineManager.setOnline(false);
  });

  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it('should_run_a_query_while_the_network_is_offline', async () => {
    const client = createQueryClient();

    await expect(
      client.fetchQuery({ queryKey: ['offline'], queryFn: () => 'loaded' }),
    ).resolves.toBe('loaded');
  });

  it('should_run_a_mutation_while_the_network_is_offline', async () => {
    const client = createQueryClient();
    const observer = new MutationObserver(client, {
      mutationFn: () => Promise.resolve('done'),
    });

    await expect(observer.mutate()).resolves.toBe('done');
  });
});
