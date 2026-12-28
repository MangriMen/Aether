import { createStore, flush } from 'solid-js';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { type Instance, RunningInstancesContext } from '@/features/instance';
import { deferred } from '@/test/deferred';
import {
  alert,
  deferredCalls,
  retryButton,
  setupQueryTest,
} from '@/test/queryTest';
import { runningInstancesValue } from '@/test/runningInstances';
import { waitUntil } from '@/test/waitUntil';

import type { GameLogEvent, LogPage, LogSource } from '../../model/gameLog';

import { FOLLOW_INTERVAL_MS, SEARCH_DEBOUNCE_MS } from '../../model/constants';

const ipc = vi.hoisted(() => ({
  listLogs: vi.fn<(instanceId: string) => Promise<LogSource[]>>(),
  readLog: vi.fn<() => Promise<LogPage>>(),
  handler: undefined as ((e: { payload: GameLogEvent }) => void) | undefined,
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    gameLogCommands: { listLogs: ipc.listLogs, readLog: ipc.readLog },
    useEventListener: (_event: unknown, handler: typeof ipc.handler) => {
      ipc.handler = handler;
    },
  };
});

import { InstanceLogsTab } from '../InstanceLogsTab';

const INSTANCE = { id: 'a' } as Instance;
const CONSOLE: LogSource = {
  id: 'console-1',
  name: 'console-1.log',
  kind: 'console',
  size: 0,
  modified: null,
};
const EMPTY_PAGE: LogPage = {
  text: '',
  start: 0,
  end: 0,
  hasMoreBefore: false,
  hasMoreAfter: false,
  size: 0,
};

const lists = deferredCalls(ipc.listLogs);
const queryTest = setupQueryTest();

const mount = () => {
  ipc.readLog.mockResolvedValue(EMPTY_PAGE);

  return queryTest.mount(() => (
    <RunningInstancesContext value={runningInstancesValue()}>
      <InstanceLogsTab instance={INSTANCE} />
    </RunningInstancesContext>
  ));
};

const NO_LOG = 'There is no log yet';

const liveLine = (seq: number, sourceId: string): GameLogEvent => ({
  seq,
  instanceId: INSTANCE.id,
  sourceId,
  start: 0,
  end: 4,
  text: 'line',
});

describe('InstanceLogsTab', () => {
  it('shows neither "no log" nor an error before the list of logs answers', async () => {
    const { container } = mount();

    await vi.waitFor(() => expect(lists.count).toBe(1));

    expect(container.textContent).not.toContain(NO_LOG);
    expect(alert(container)).toBeNull();

    await lists.answer(0, []);
    await waitUntil(() => expect(container.textContent).toContain(NO_LOG));

    queryTest.expectNothingLeaked();
  });

  it('shows an error when the list of logs fails, and the logs after a retry', async () => {
    const { container } = mount();

    await lists.fail(0);
    await waitUntil(() =>
      expect(alert(container)?.textContent).toContain('Failed to load the log'),
    );

    retryButton(container).click();
    await lists.answer(1, [CONSOLE]);

    await waitUntil(() => expect(alert(container)).toBeNull());
    await waitUntil(() => expect(container.textContent).toContain('Last run'));
    queryTest.expectNothingLeaked();
  });

  it('keeps the log when a refetch of the list fails', async () => {
    const { container, client } = mount();

    await lists.answer(0, [CONSOLE]);
    await waitUntil(() => expect(container.textContent).toContain('Last run'));

    const refetch = client.refetchQueries();

    await lists.fail(1);
    await refetch;
    await waitUntil(() => expect(client.isFetching()).toBe(0));

    expect(alert(container)).toBeNull();
    expect(container.textContent).toContain('Last run');
    queryTest.expectNothingLeaked();
  });

  it('asks for the list of logs once for new logs announced while it loads', async () => {
    mount();

    await lists.answer(0, [CONSOLE]);
    await waitUntil(() => expect(ipc.readLog).toHaveBeenCalled());

    ipc.handler?.({ payload: liveLine(1, 'console-2') });
    await vi.waitFor(() => expect(lists.count).toBe(2));
    ipc.handler?.({ payload: liveLine(2, 'console-3') });

    await lists.answer(1, [
      { ...CONSOLE, id: 'console-3' },
      { ...CONSOLE, id: 'console-2' },
      CONSOLE,
    ]);
    // The newest console log is the live one now: its tail is read.
    await waitUntil(() =>
      expect(ipc.readLog).toHaveBeenCalledWith(
        INSTANCE.id,
        'console-3',
        { kind: 'tail' },
        expect.any(Number),
      ),
    );

    expect(lists.count).toBe(2);
    queryTest.expectNothingLeaked();
  });

  it.each([
    ['a log held whole', 100],
    ['a searched log', 64 * 1024 * 1024],
  ])(
    'says %s is read in part instead of judging the search, and reads on after a retry',
    async (_name, size) => {
      const tail: LogPage = {
        text: 'last\n',
        start: 5,
        end: 10,
        hasMoreBefore: true,
        hasMoreAfter: false,
        size,
      };
      const answer = deferred<LogPage>();
      const { container } = mount();

      ipc.readLog
        .mockReset()
        .mockReturnValueOnce(answer.promise)
        .mockRejectedValue(new Error('gone'));

      await lists.answer(0, [CONSOLE]);
      await waitUntil(() => expect(ipc.readLog).toHaveBeenCalled());

      const search = container.querySelector('input')!;
      vi.useFakeTimers({ shouldAdvanceTime: true });
      onTestFinished(() => void vi.useRealTimers());
      search.value = 'needle';
      search.dispatchEvent(new InputEvent('input', { bubbles: true }));
      // A large log is searched with the filter as it stands after the typing pause.
      await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
      flush();
      answer.resolve(tail);

      await waitUntil(() =>
        expect(alert(container)?.textContent).toContain(
          'Part of the log could not be read',
        ),
      );
      expect(container.textContent).not.toContain('Nothing found');
      expect(container.textContent).not.toContain('Too many matches');

      const reads = ipc.readLog.mock.calls.length;
      ipc.readLog.mockResolvedValue({
        ...tail,
        text: 'needle\n',
        start: 0,
        end: 5,
        hasMoreBefore: false,
      });
      retryButton(container).click();

      await waitUntil(() => expect(alert(container)).toBeNull());
      expect(ipc.readLog.mock.calls.length).toBeGreaterThan(reads);
    },
  );

  it('follows latest.log while the game runs, and reads it anew when it is replaced', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => void vi.useRealTimers());

    const [state, setState] = createStore({
      instances: { [INSTANCE.id]: { isLoading: false, isRunning: true } },
    });
    const running = runningInstancesValue(state);

    const page = (text: string, start: number): LogPage => ({
      ...EMPTY_PAGE,
      text,
      start,
      end: start + text.length,
      size: start + text.length,
    });
    ipc.readLog.mockReset().mockResolvedValue(page('one\n', 0));

    queryTest.mount(() => (
      <RunningInstancesContext value={running}>
        <InstanceLogsTab instance={INSTANCE} />
      </RunningInstancesContext>
    ));
    // With no console log in the list, latest.log is what is shown.
    await lists.answer(0, [
      { ...CONSOLE, id: 'game-latest', name: 'latest.log', kind: 'game' },
    ]);
    await waitUntil(() => expect(ipc.readLog).toHaveBeenCalledTimes(1));

    const lookAgain = async (answer: LogPage) => {
      ipc.readLog.mockClear().mockResolvedValue(answer);
      await vi.advanceTimersByTimeAsync(FOLLOW_INTERVAL_MS);
      flush();

      return ipc.readLog.mock.calls.map((call: unknown[]) => call[2]);
    };

    // A line still being written is left where it is.
    expect(await lookAgain(page('tw', 4))).toEqual([{ kind: 'after', at: 4 }]);
    expect(await lookAgain(page('two\n', 4))).toEqual([
      { kind: 'after', at: 4 },
    ]);
    expect(await lookAgain(page('', 8))).toEqual([{ kind: 'after', at: 8 }]);

    // Shorter than what was read: another file, whose end is read.
    expect(await lookAgain(page('new\n', 0))).toEqual([
      { kind: 'after', at: 8 },
      { kind: 'tail' },
    ]);

    // The game ends: one last look. Nothing looks after it, so its failure is shown.
    ipc.readLog.mockClear().mockRejectedValue(new Error('gone'));
    setState((draft) => {
      draft.instances[INSTANCE.id]!.isRunning = false;
    });
    await waitUntil(() =>
      expect(alert(document.body)?.textContent).toContain(
        'Part of the log could not be read',
      ),
    );
    expect(await lookAgain(page('end', 4))).toEqual([]);

    retryButton(document.body).click();
    await waitUntil(() => expect(alert(document.body)).toBeNull());
  });
});
