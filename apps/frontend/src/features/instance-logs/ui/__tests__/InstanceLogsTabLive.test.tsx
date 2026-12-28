import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { type Instance, RunningInstancesContext } from '@/features/instance';
import { fakeLayout, restoreLayout } from '@/test/fakeLayout';
import { setupQueryTest } from '@/test/queryTest';
import { runningInstancesValue } from '@/test/runningInstances';
import { waitUntil } from '@/test/waitUntil';

import type { GameLogEvent, LogPage, LogSource } from '../../model/gameLog';

const ipc = vi.hoisted(() => ({
  listLogs: vi.fn<() => Promise<LogSource[]>>(),
  readLog: vi.fn<() => Promise<LogPage>>(),
  handler: undefined as ((e: { payload: GameLogEvent }) => void) | undefined,
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<typeof Ipc>()),
  gameLogCommands: { listLogs: ipc.listLogs, readLog: ipc.readLog },
  useEventListener: (_event: unknown, handler: typeof ipc.handler) => {
    ipc.handler = handler;
  },
}));

import { InstanceLogsTab } from '../InstanceLogsTab';

const INSTANCE = { id: 'a' } as Instance;
const CONSOLE: LogSource = {
  id: 'console-1',
  name: 'console-1.log',
  kind: 'console',
  size: 0,
  modified: null,
};

const page = (text: string, start: number): LogPage => ({
  text,
  start,
  end: start + text.length,
  hasMoreBefore: false,
  hasMoreAfter: false,
  size: start + text.length,
});

const queryTest = setupQueryTest();

beforeEach(() => {
  fakeLayout();
  ipc.listLogs.mockReset().mockResolvedValue([CONSOLE]);
  ipc.readLog.mockReset().mockResolvedValue(page('one\n', 0));
});

afterEach(restoreLayout);

const open = async () => {
  const { container } = queryTest.mount(() => (
    <RunningInstancesContext value={runningInstancesValue()}>
      <InstanceLogsTab instance={INSTANCE} />
    </RunningInstancesContext>
  ));
  await waitUntil(() => expect(container.textContent).toContain('one'));

  return container;
};

const announce = (
  text: string,
  start: number,
  other: Partial<GameLogEvent> = {},
) => {
  ipc.handler?.({
    payload: {
      seq: start,
      instanceId: INSTANCE.id,
      sourceId: CONSOLE.id,
      start,
      end: start + text.length,
      text,
      ...other,
    },
  });
  flush();
};

const count = (container: Element, word: string) =>
  container.textContent.split(word).length - 1;

describe('live lines in the log', () => {
  it('adds announced lines at the end without reading the file', async () => {
    const container = await open();

    announce('two\n', 4);
    await waitUntil(() => expect(container.textContent).toContain('two'));
    // The same range again adds nothing.
    announce('two\n', 4);
    announce('three\n', 8);
    await waitUntil(() => expect(container.textContent).toContain('three'));

    expect(count(container, 'two')).toBe(1);
    expect(container.textContent).toMatch(/one.*two.*three/);
    expect(ipc.readLog).toHaveBeenCalledTimes(1);
  });

  it('reads the file when lines were missed', async () => {
    const container = await open();
    ipc.readLog.mockResolvedValue(page('two\nthree\n', 4));

    announce('three\n', 8);

    await waitUntil(() => expect(container.textContent).toContain('two'));
    expect(count(container, 'three')).toBe(1);
  });

  it('leaves out lines of another log or another instance', async () => {
    const container = await open();

    announce('foreign\n', 4, { instanceId: 'b' });
    announce('elsewhere\n', 4, { sourceId: 'console-0' });
    announce('two\n', 4);
    await waitUntil(() => expect(container.textContent).toContain('two'));

    expect(container.textContent).not.toContain('foreign');
    expect(container.textContent).not.toContain('elsewhere');
  });
});
