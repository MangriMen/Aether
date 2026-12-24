import { useMutation } from '@tanstack/solid-query';
import { describe, expect, it, vi } from 'vitest';

import { logError } from '@/shared/log';
import { setupQueryTest } from '@/test/queryTest';

import { createQueryClient } from '../queryClient';

vi.mock('@/shared/log', () => ({ logError: vi.fn() }));

describe('a failed mutation', () => {
  const { mount } = setupQueryTest();

  // Handlers call `void mutate()` without a `catch`: an unhandled rejection fails the run.
  it('should_be_logged_once_when_the_caller_ignores_its_promise', async () => {
    const failure = new Error('failed');
    let run: (() => void) | undefined;

    const View = () => {
      const mutation = useMutation(() => ({
        mutationFn: () => Promise.reject(failure),
      }));

      run = () => void mutation.mutate();

      return null;
    };

    mount(() => <View />, createQueryClient());
    run!();

    await vi.waitFor(() => expect(logError).toHaveBeenCalled());
    // Unhandled rejections are reported after the microtasks are drained.
    await new Promise((resolve) => setTimeout(resolve));

    expect(logError).toHaveBeenCalledExactlyOnceWith(
      'Mutation failed:',
      failure,
    );
  });

  it('should_be_logged_once_when_another_mutation_waits_for_it', async () => {
    const failure = new Error('failed');
    let run: (() => void) | undefined;
    let outerFailed = false;

    const View = () => {
      const inner = useMutation(() => ({
        mutationFn: () => Promise.reject(failure),
      }));
      const outer = useMutation(() => ({
        mutationFn: () => inner.mutate(),
        onError: () => {
          outerFailed = true;
        },
      }));

      run = () => void outer.mutate();

      return null;
    };

    vi.mocked(logError).mockClear();
    mount(() => <View />, createQueryClient());
    run!();

    await vi.waitFor(() => expect(outerFailed).toBe(true));

    expect(logError).toHaveBeenCalledExactlyOnceWith(
      'Mutation failed:',
      failure,
    );
  });

  it('should_not_be_logged_when_the_app_expects_it', async () => {
    const cancelled = new Error('cancelled');
    const isExpected = vi.fn((error: unknown) => error === cancelled);
    let run: (() => void) | undefined;

    const View = () => {
      const mutation = useMutation(() => ({
        mutationFn: () => Promise.reject(cancelled),
      }));

      run = () => void mutation.mutate();

      return null;
    };

    vi.mocked(logError).mockClear();
    mount(() => <View />, createQueryClient({ isExpected }));
    run!();

    await vi.waitFor(() => expect(isExpected).toHaveBeenCalled());

    expect(logError).not.toHaveBeenCalled();
  });
});
