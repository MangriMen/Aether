import { flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import { button } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import type { ProgressEvent } from '../../model/progressEvent';

import { useProgressStore } from '../../model/progressStore';
import { createProgressWriter } from '../../model/progressUpdates';
import { offerTaskRetry, withdrawTaskRetry } from '../../model/taskRetry';
import { ProgressDetailsDialog } from '../ProgressDetailsDialog';
import { ProgressPopover } from '../ProgressPopover';

const queryTest = setupQueryTest();

const bar = (
  id: string,
  event: ProgressEvent['event'],
  extra: Partial<ProgressEvent> = {},
): ProgressEvent => ({
  event,
  progressBarId: id,
  message: '',
  fraction: 0.4,
  stage: 'downloading',
  status: { type: 'running' },
  parentId: null,
  mirrorOf: null,
  bytesDone: null,
  bytesTotal: null,
  speed: null,
  cancel: null,
  ...extra,
});

const install = (instanceId: string, contentId: string) =>
  ({
    type: 'pack_download',
    instancePath: instanceId,
    packName: instanceId,
    icon: null,
    packId: contentId,
    packVersion: null,
  }) as const;

const failed = (): Partial<ProgressEvent> => ({
  status: {
    type: 'failed',
    error: {
      type: 'instance',
      payload: { code: 'NOT_FOUND', payload: { instanceId: 'abc' } },
    },
  },
});

const show = (bars: ProgressEvent[]) => {
  const [, setStore] = useProgressStore();
  setStore((draft) => {
    draft.payloads = Object.fromEntries(
      bars.map((each) => [each.progressBarId, each]),
    );
    draft.retries = {};
    draft.heldByGame = {};
  });
  flush();
};

const rows = (root: ParentNode) =>
  [...root.querySelectorAll('[role="group"][aria-label]')].map(
    (row) => row.textContent,
  );

describe('the list and the window of the tasks', () => {
  it('show the same rows in the same order', async () => {
    show([
      bar('game', {
        type: 'minecraft_download',
        instanceId: 'a',
        instanceName: 'Stone age',
      }),
      bar('file', { type: 'file_download', fileName: 'sodium.jar' }),
      bar('mod', install('Fabric', 'lithium'), failed()),
    ]);

    queryTest.mount(() => (
      <>
        <div data-testid='list'>
          <ProgressPopover onShowDetails={() => {}} />
        </div>
        <ProgressDetailsDialog open />
      </>
    ));

    const list = () => rows(document.querySelector('[data-testid="list"]')!);

    await waitUntil(() => expect(list()).toHaveLength(3));
    expect(list()[0]).toContain('Fabric');
    expect(rows(document.querySelector('[role="dialog"]')!)).toEqual(list());
  });

  it('offer to retry the install of a mod and nothing else', async () => {
    const run = vi.fn();
    show([
      bar('game', install('Vanilla', 'pack'), failed()),
      bar('mod', install('Fabric', 'lithium'), failed()),
    ]);
    offerTaskRetry({ instanceId: 'Fabric', contentId: 'lithium' }, run);

    queryTest.mount(() => <ProgressPopover onShowDetails={() => {}} />);

    await waitUntil(() => expect(rows(document.body)).toHaveLength(2));
    const retries = [...document.querySelectorAll('button')].filter(
      (each) => each.textContent === 'Retry',
    );
    expect(retries).toHaveLength(1);

    button(document.body, 'Retry')!.click();
    flush();

    expect(run).toHaveBeenCalledOnce();

    // The bar of the new run takes the place of the failed one.
    const [, setStore] = useProgressStore();
    createProgressWriter(setStore)(bar('again', install('Fabric', 'lithium')));
    flush();

    await waitUntil(() => expect(rows(document.body)).toHaveLength(2));
    expect(rows(document.body).join()).not.toContain('Retry');
  });

  it('keep what was told before the events of the run came, or by a later offer', async () => {
    const target = { instanceId: 'Fabric', contentId: 'lithium' };
    const held = 'The file was in use by the running game';
    show([]);
    // The answer of the command came first.
    offerTaskRetry(target, vi.fn(), true);

    const [, setStore] = useProgressStore();
    const write = createProgressWriter(setStore);
    write(bar('mod', install('Fabric', 'lithium')));
    write(bar('mod', install('Fabric', 'lithium'), failed()));
    // A run that fails before it has a bar says nothing of the game.
    offerTaskRetry(target, vi.fn(), false);
    flush();

    queryTest.mount(() => <ProgressPopover onShowDetails={() => {}} />);

    await waitUntil(() => expect(rows(document.body).join()).toContain(held));
  });

  it('keep saying that the game held the file until the install runs again', async () => {
    const target = { instanceId: 'Fabric', contentId: 'lithium' };
    const held = 'The file was in use by the running game';
    show([bar('mod', install('Fabric', 'lithium'), failed())]);
    offerTaskRetry(target, vi.fn(), true);

    queryTest.mount(() => <ProgressPopover onShowDetails={() => {}} />);

    await waitUntil(() => expect(rows(document.body).join()).toContain(held));

    // The old task stays until the new run has a bar of its own.
    withdrawTaskRetry(target);
    flush();
    expect(rows(document.body).join()).toContain(held);

    const [, setStore] = useProgressStore();
    const write = createProgressWriter(setStore);
    write(bar('again', install('Fabric', 'lithium')));
    write(bar('again', install('Fabric', 'lithium'), failed()));
    flush();

    await waitUntil(() =>
      expect(rows(document.body).join()).not.toContain(held),
    );
  });
});
