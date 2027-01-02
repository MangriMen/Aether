import { describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { button } from '@/test/dom';
import {
  alert,
  deferredCalls,
  retryButton,
  setupQueryTest,
} from '@/test/queryTest';
import { waitForText, waitUntil } from '@/test/waitUntil';

const listImporters = vi.hoisted(() => vi.fn<() => Promise<unknown[]>>());

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceCommands: { ...original.instanceCommands, listImporters },
  };
});

vi.mock('@/features/instance-import', () => ({
  ImportInstanceView: () => <div data-testid='view' />,
}));

import { ImportInstance } from '../ImportInstance';

const calls = deferredCalls(listImporters);
const queryTest = setupQueryTest();

const mount = () => queryTest.mount(() => <ImportInstance />).container;

const loading = (container: HTMLElement) =>
  container.querySelector('[data-testid="importers-loading"]');

const view = (container: HTMLElement) =>
  container.querySelector('[data-testid="view"]');

describe('ImportInstance', () => {
  it('shows a loading state, then the import view', async () => {
    const container = mount();

    expect(loading(container)).not.toBeNull();
    expect(container.textContent).not.toContain('No import options');

    await calls.answer(0, [{ id: 'a' }]);
    await waitUntil(() => expect(view(container)).not.toBeNull());

    expect(loading(container)).toBeNull();
    queryTest.expectNothingLeaked();
  });

  it('shows an error, not the empty message, and the view after a retry', async () => {
    const container = mount();

    await calls.fail(0);
    await waitUntil(() => expect(alert(container)).not.toBeNull());

    expect(container.textContent).not.toContain('No import options');

    retryButton(container).click();
    await calls.answer(1, [{ id: 'a' }]);
    await waitUntil(() => expect(view(container)).not.toBeNull());

    expect(alert(container)).toBeNull();
    expect(queryTest.state.outerFallbackShown).toBe(false);
    expect(queryTest.state.outerErrorShown).toBe(false);
  });

  it('shows the empty message for an empty list', async () => {
    const container = mount();

    await calls.answer(0, []);
    await waitForText(container, 'No import options');

    expect(view(container)).toBeNull();
    queryTest.expectNothingLeaked();
  });

  it('offers the plugins page only without an importer', async () => {
    const onOpenPlugins = vi.fn();
    const empty = queryTest.mount(() => (
      <ImportInstance onOpenPlugins={onOpenPlugins} />
    )).container;

    await calls.answer(0, []);
    await waitForText(empty, 'Open plugins');
    button(empty, 'Open plugins')!.click();

    expect(onOpenPlugins).toHaveBeenCalledTimes(1);

    queryTest.unmountAll();
    const filled = mount();

    await calls.answer(1, [{ id: 'a' }]);
    await waitUntil(() => expect(view(filled)).not.toBeNull());

    expect(filled.textContent).not.toContain('Open plugins');
  });
});
