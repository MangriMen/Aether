import { flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type { InstanceDto } from '@/platform/bindings/instance';
import type * as Ipc from '@/platform/ipc';

import {
  alert,
  deferredCalls,
  hasSkeleton,
  retryButton,
  setupQueryTest,
} from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  getDir: vi.fn(() => Promise.resolve('C:/instances/b')),
  listBroken: vi.fn(() => Promise.resolve([] as unknown[])),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceCommands: { ...original.instanceCommands, ...commands },
  };
});
vi.mock('@solidjs/router', () => ({ useNavigate: () => vi.fn() }));
vi.mock('../Header', () => ({ Header: () => null }));
vi.mock('../Body', () => ({ Body: () => null }));
vi.mock('../NotInstalledNotice', () => ({ NotInstalledNotice: () => null }));

import { InstancePage } from '../InstancePage';

const list = deferredCalls<InstanceDto[]>(commands.list);
const get = deferredCalls<InstanceDto>(commands.get);
const queryTest = setupQueryTest();

const NOT_FOUND = { type: 'instance', payload: { code: 'NOT_FOUND' } };
const NOT_FOUND_TEXT = 'Instance "b" not found';

const mount = () =>
  queryTest.mount(() => (
    <InstancePage
      params={{ id: 'b' }}
      location={{} as never}
      data={undefined}
    />
  )).container;

describe('InstancePage', () => {
  it('should_say_the_instance_is_not_found', async () => {
    const container = mount();

    await list.answer(0, []);
    await get.fail(0, NOT_FOUND);
    await waitUntil(() =>
      expect(container.textContent).toContain(NOT_FOUND_TEXT),
    );

    expect(alert(container)).toBeNull();
  });

  it('should_offer_a_retry_after_any_other_failure', async () => {
    const container = mount();

    await list.answer(0, []);
    await get.fail(0);
    await waitUntil(() => expect(alert(container)).not.toBeNull());

    expect(container.textContent).not.toContain(NOT_FOUND_TEXT);

    retryButton(container).click();
    flush();
    await get.fail(1, NOT_FOUND);
    await waitUntil(() =>
      expect(container.textContent).toContain(NOT_FOUND_TEXT),
    );
  });

  it('should_say_what_happened_to_a_damaged_instance_instead_of_a_loading_error', async () => {
    commands.listBroken.mockResolvedValueOnce([
      {
        id: 'b',
        dir: 'C:/instances/b',
        origin: 'database',
        reason: { code: 'INVALID_COLUMN', payload: { column: 'env_vars' } },
      },
    ]);
    const container = mount();

    await list.answer(0, []);
    await get.fail(0);
    await waitUntil(() =>
      expect(container.textContent).toContain(
        'The settings of this instance are damaged',
      ),
    );

    expect(alert(container)).toBeNull();
  });

  it('should_keep_loading_while_the_instance_is_fetched_after_a_failed_list', async () => {
    const container = mount();

    await list.fail(0);
    await waitUntil(() => expect(get.count).toBe(1));

    await waitUntil(() => expect(hasSkeleton(container)).toBe(true));
    expect(alert(container)).toBeNull();
  });
});
