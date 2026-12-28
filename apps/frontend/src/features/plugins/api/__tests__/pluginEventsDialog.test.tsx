import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { PluginEventKindDto } from '@/platform/bindings/plugin';
import type * as Ipc from '@/platform/ipc';

import { createFakeEvent } from '@/test/fakeEvent';
import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import type { PendingCommandApproval } from '../../model/commandApproval';

const mocks = vi.hoisted(() => ({
  listPendingCommandApprovals: vi.fn(),
  get: vi.fn(),
  requestUserAttention: vi.fn(() => Promise.resolve()),
  event: undefined as unknown,
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<typeof Ipc>()),
  pluginsCommands: {
    listPendingCommandApprovals: mocks.listPendingCommandApprovals,
    get: mocks.get,
  },
  pluginsEvents: {
    get pluginEventDto() {
      return mocks.event;
    },
  },
}));
vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({
    requestUserAttention: mocks.requestUserAttention,
  }),
  UserAttentionType: { Informational: 2 },
}));

import { CommandApprovalDialog } from '../../ui/CommandApprovalDialog';
import { pluginKeys } from '../pluginQueryKeys';
import { usePluginEventListener } from '../usePluginEventListener';

type Payload = PluginEventKindDto;

const queryTest = setupQueryTest();

// What the backend holds.
let pending: PendingCommandApproval[] = [];
let pluginName = '';
let fake: ReturnType<typeof createFakeEvent<Payload>>;

const APPROVAL: PendingCommandApproval = {
  requestId: 'r1',
  pluginId: 'packwiz',
  java: 'java',
  currentDir: 'C:/cache',
  options: [],
  target: 'a.jar',
  rest: [],
  jar: null,
  onceOnly: null,
  expiresAt: new Date(Date.now() + 300_000).toISOString(),
};

beforeEach(() => {
  pending = [];
  pluginName = 'Packwiz';
  fake = createFakeEvent<Payload>();
  mocks.event = fake.event;
  mocks.requestUserAttention.mockClear();
  mocks.listPendingCommandApprovals.mockReset();
  mocks.listPendingCommandApprovals.mockImplementation(async () => pending);
  mocks.get.mockReset();
  mocks.get.mockImplementation(async () => ({
    manifest: { metadata: { id: 'packwiz', name: pluginName } },
  }));
});

const Listener = () => {
  usePluginEventListener();

  return null;
};

const mount = async () => {
  const { client } = queryTest.mount(() => (
    <>
      <Listener />
      <CommandApprovalDialog />
    </>
  ));

  // The questions are read once at the start: an event comes after that answer here.
  await waitUntil(() =>
    expect(client.getQueryData(pluginKeys.commandApprovals())).toEqual([]),
  );
  fake.register();
};

const dialog = () => document.querySelector('[role="dialog"]');

const request = () => {
  pending = [APPROVAL];
  fake.send({
    type: 'command_approval_requested',
    pluginId: 'packwiz',
    requestId: 'r1',
  });
};

describe('plugin events', () => {
  it('asks about a command once a plugin reports it waits', async () => {
    await mount();
    expect(dialog()).toBeNull();

    request();

    await waitUntil(() =>
      expect(dialog()?.textContent).toContain('Packwiz (packwiz)'),
    );
    expect(mocks.requestUserAttention).toHaveBeenCalledTimes(1);
  });

  it('asks about a command reported before the listener was there', async () => {
    const { client } = queryTest.mount(() => (
      <>
        <Listener />
        <CommandApprovalDialog />
      </>
    ));
    await waitUntil(() =>
      expect(client.getQueryData(pluginKeys.commandApprovals())).toEqual([]),
    );

    pending = [APPROVAL];
    fake.register();

    await waitUntil(() =>
      expect(dialog()?.textContent).toContain('Packwiz (packwiz)'),
    );
  });

  it('asks about a command reported while the list is first read', async () => {
    let answer: (value: PendingCommandApproval[]) => void = () => {};
    mocks.listPendingCommandApprovals.mockImplementationOnce(
      () => new Promise((resolve) => (answer = resolve)),
    );
    queryTest.mount(() => (
      <>
        <Listener />
        <CommandApprovalDialog />
      </>
    ));
    await waitUntil(() =>
      expect(mocks.listPendingCommandApprovals).toHaveBeenCalled(),
    );

    fake.register();
    request();
    // The first read answers with what was there before the request.
    answer([]);

    await waitUntil(() =>
      expect(dialog()?.textContent).toContain('Packwiz (packwiz)'),
    );
  });

  it('takes the question away once it is resolved elsewhere', async () => {
    await mount();
    request();
    await waitUntil(() => expect(dialog()).not.toBeNull());

    pending = [];
    fake.send({
      type: 'command_approval_resolved',
      pluginId: 'packwiz',
      requestId: 'r1',
      outcome: 'answered',
    });

    await waitUntil(() => expect(dialog()).toBeNull());
  });

  it.each([
    ['sync', { type: 'sync' }],
    ['edit', { type: 'edit', pluginId: 'packwiz' }],
  ])('reads the plugin again after "%s"', async (_, payload) => {
    await mount();
    request();
    await waitUntil(() =>
      expect(dialog()?.textContent).toContain('Packwiz (packwiz)'),
    );

    pluginName = 'Renamed';
    fake.send(payload as Payload);

    await waitUntil(() =>
      expect(dialog()?.textContent).toContain('Renamed (packwiz)'),
    );
  });

  it('keeps the safe answer focused when a question shows', async () => {
    await mount();

    request();

    await waitUntil(() =>
      expect(document.activeElement?.textContent).toBe('Deny'),
    );
  });
});
