import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { button } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import type { ProgressEvent } from '../../model/progressEvent';

import { useProgressStore } from '../../model/progressStore';
import { createProgressWriter } from '../../model/progressUpdates';
import { ProgressDetailsDialog } from '../ProgressDetailsDialog';

const queryTest = setupQueryTest();

const event = (id: string, status: ProgressEvent['status']): ProgressEvent =>
  ({
    event: { type: 'file_download', fileName: `${id}.jar` },
    progressBarId: id,
    message: '',
    fraction: 0,
    stage: null,
    // A copy: the store writes later statuses into the object it was given.
    status: { ...status },
    parentId: null,
    mirrorOf: null,
    bytesDone: null,
    bytesTotal: null,
    speed: null,
    cancel: null,
  }) as unknown as ProgressEvent;

const RUNNING = { type: 'running' } as const;
const DONE = { type: 'done' } as const;
const FAILED = {
  type: 'failed',
  error: { type: 'application', payload: { code: 'INTERNAL' } },
} as unknown as ProgressEvent['status'];

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const [, setStore] = useProgressStore();
  setStore((draft) => {
    draft.payloads = {};
  });
  flush();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const open = () => {
  const [, setStore] = useProgressStore();
  const write = createProgressWriter(setStore);
  queryTest.mount(() => <ProgressDetailsDialog open />);

  return (payload: ProgressEvent) => {
    write(payload);
    flush();
  };
};

const shown = () => document.querySelector('[role="dialog"]')!.textContent;
const clear = () => button(document.body, 'Clear finished');

describe('clearing finished tasks', () => {
  it('removes the finished ones and keeps the running ones', async () => {
    const write = open();

    write(event('done', RUNNING));
    write(event('broken', RUNNING));
    write(event('busy', RUNNING));
    expect(clear()).toBeUndefined();

    write(event('done', DONE));
    write(event('broken', FAILED));
    clear()!.click();

    await waitUntil(() => expect(shown()).not.toContain('done.jar'));
    expect(shown()).not.toContain('broken.jar');
    expect(shown()).toContain('busy.jar');
    expect(clear()).toBeUndefined();
  });

  it('does not bring a cleared task back on a late running event', async () => {
    const write = open();

    write(event('done', DONE));
    clear()!.click();
    await waitUntil(() => expect(shown()).not.toContain('done.jar'));

    write(event('done', RUNNING));

    expect(shown()).not.toContain('done.jar');
  });

  it('keeps a task finished when a running event comes after its end', () => {
    const write = open();

    write(event('done', DONE));
    write(event('done', RUNNING));

    expect(clear()).toBeDefined();
  });
});
