import { createRoot, createSignal, createStore, flush, Show } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import {
  deferredCalls,
  setupQueryHarness,
} from '../../../../test/queryBoundaryHarness';
import { waitUntil } from '../../../../test/waitUntil';

const gamesCarryOnUpdate = vi.hoisted(() => vi.fn<() => Promise<boolean>>());
const instances = vi.hoisted(() => ({
  read: () => [] as { id: string; name: string }[],
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    updateCommands: { ...original.updateCommands, gamesCarryOnUpdate },
  };
});
vi.mock('@/features/instance', async (importActual) => ({
  ...(await importActual<Record<string, unknown>>()),
  useInstances: () => ({
    get data() {
      return instances.read();
    },
  }),
}));

import { RunningInstancesContext } from '@/features/instance';

import { useGamesCarryOnUpdate } from '../../api/updateQueries';
import { updateKeys } from '../../api/updateQueryKeys';
import { useRunningGames } from '../useRunningGames';

const calls = deferredCalls(gamesCarryOnUpdate);
const { answer, fail } = calls;
const harness = setupQueryHarness();
const { state } = harness;

instances.read = () => [
  { id: 'a', name: 'Alpha' },
  { id: 'b', name: 'Beta' },
];

type GameState = { isLoading: boolean; isRunning: boolean };

const RUNNING: GameState = { isLoading: false, isRunning: true };

let games: ReturnType<typeof useRunningGames> | undefined;
let watched: ReturnType<typeof useGamesCarryOnUpdate> | undefined;
const [isOpen, setIsOpen] = createRoot(() => createSignal(true));

/**
 * Mounts the hook under the running games. `isOpen` stands for a part of the app that opens and
 * shows whether the games carry on (the update dialog); `watchedKey` is a second observer of one
 * question, to wait until a refetch of it is under way.
 */
const mountGames = (watchedKey: string[] = []) => {
  const [running, setRunning] = createStore<{
    instances: Record<string, GameState>;
  }>({ instances: {} });
  const value = [running, {}] as unknown as Parameters<
    typeof RunningInstancesContext
  >[0]['value'];

  setIsOpen(true);
  flush();

  const Probe = () => {
    games = useRunningGames();
    watched = useGamesCarryOnUpdate(() => watchedKey);

    return (
      <Show when={isOpen()} fallback='closed'>
        {String(games.keepsGames())}
      </Show>
    );
  };

  const { client, container } = harness.mount(() => (
    <RunningInstancesContext value={value}>
      <Probe />
    </RunningInstancesContext>
  ));

  // Writes are made outside the root, as an event would.
  const run = (id: string, game: GameState) => {
    setRunning((draft) => {
      draft.instances[id] = game;
    });
    flush();
  };

  return { client, container, run };
};

describe('useRunningGames with the carry on question', () => {
  it('should_not_ask_nor_keep_games_when_none_runs', () => {
    mountGames();

    expect(calls.count).toBe(0);
    expect(games!.keepsGames()).toBe(false);
    expect(games!.isBlocked()).toBe(false);
    expect(state.outerFallbackShown).toBe(false);
    expect(state.outerErrorShown).toBe(false);
  });

  it('should_block_until_the_answer_says_the_game_carries_on', async () => {
    const { container, run } = mountGames();

    run('a', RUNNING);

    expect(calls.count).toBe(1);
    expect(games!.isBlocked()).toBe(true);
    expect(container.textContent).toBe('false');

    await answer(0, true);
    await waitUntil(() => expect(container.textContent).toBe('true'));

    expect(games!.isBlocked()).toBe(false);
    expect(state.outerFallbackShown).toBe(false);
    expect(state.diagnostics).toEqual([]);
  });

  it('should_ask_again_and_block_until_the_answer_when_another_game_starts', async () => {
    const { container, run } = mountGames();

    run('a', RUNNING);
    await answer(0, true);
    await waitUntil(() => expect(container.textContent).toBe('true'));

    run('b', RUNNING);

    expect(calls.count).toBe(2);
    expect(container.textContent).toBe('false');

    await answer(1, true);
    await waitUntil(() => expect(container.textContent).toBe('true'));
  });

  it('should_not_hold_what_opens_when_the_question_is_asked_again', async () => {
    const { client, container, run } = mountGames(['a:running']);

    run('a', RUNNING);
    await answer(0, true);
    await waitUntil(() => expect(container.textContent).toBe('true'));
    setIsOpen(false);
    flush();

    void client.invalidateQueries({ queryKey: updateKeys.all });
    await vi.waitFor(() => expect(calls.count).toBe(2));
    await waitUntil(() => expect(watched!.isFetching).toBe(true));
    setIsOpen(true);
    flush();

    expect(container.textContent).toBe('true');

    await answer(1, false);
    await waitUntil(() => expect(container.textContent).toBe('false'));
    expect(state.outerFallbackShown).toBe(false);
  });

  it('should_keep_blocking_without_throwing_when_the_question_fails', async () => {
    const { client, run } = mountGames();

    run('a', RUNNING);
    await fail(0);
    await waitUntil(() =>
      expect(
        client.getQueryState(updateKeys.gamesCarryOn(['a:running']))?.status,
      ).toBe('error'),
    );

    expect(games!.isBlocked()).toBe(true);
    expect(state.outerErrorShown).toBe(false);
  });
});
