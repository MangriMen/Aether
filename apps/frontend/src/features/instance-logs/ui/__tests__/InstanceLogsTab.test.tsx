import { describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import {
  type Instance,
  RunningInstancesContext,
  type RunningInstancesContextValue,
} from '@/features/instance';
import {
  alert,
  deferredCalls,
  retryButton,
  setupQueryTest,
} from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import type { GameLogEvent, LogPage, LogSource } from '../../model/gameLog';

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

/** No game runs and none launches. */
const NOTHING_RUNS: RunningInstancesContextValue = [
  { instances: {} },
  {
    get: () => undefined,
    setIsLoading: () => undefined,
    refresh: () => Promise.resolve(),
  },
];

const lists = deferredCalls(ipc.listLogs);
const queryTest = setupQueryTest();

const mount = () => {
  ipc.readLog.mockResolvedValue(EMPTY_PAGE);

  return queryTest.mount(() => (
    <RunningInstancesContext value={NOTHING_RUNS}>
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
});
