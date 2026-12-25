import { QueryClient, QueryObserver } from '@tanstack/solid-query';
import { describe, expect, it } from 'vitest';

import { waitUntil } from '@/test/waitUntil';

import { instanceCache } from '../instanceCache';
import { instanceKeys } from '../instanceQueryKeys';

describe('instanceCache.invalidate.content', () => {
  it('should_not_keep_a_first_read_asked_for_before_the_change', async () => {
    const client = new QueryClient();
    const answers: ((value: string) => void)[] = [];
    const observer = new QueryObserver(client, {
      queryKey: instanceKeys.content('a'),
      queryFn: () => new Promise<string>((resolve) => answers.push(resolve)),
    });
    const unsubscribe = observer.subscribe(() => {});

    const read = instanceCache.invalidate.content(client, 'a');
    await waitUntil(() => expect(answers).toHaveLength(2));
    answers[0]!('before');
    answers[1]!('after');
    await read;

    expect(observer.getCurrentResult().data).toBe('after');
    unsubscribe();
  });
});
