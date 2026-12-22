import { For } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import {
  alert,
  deferredCalls,
  hasSkeleton,
  retryButton,
  setupQueryTest,
} from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({ listContent: vi.fn() }));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  instanceCommands: commands,
}));
vi.mock('@solidjs/router', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useNavigate: () => vi.fn(),
}));
vi.mock('../ContentControls', () => ({ ContentControls: () => null }));
vi.mock('../InstallContentButton', () => ({
  InstallContentButton: () => null,
}));
vi.mock('../ContentTable', () => ({
  ContentTable: (props: { data: { fileName: string }[] }) => (
    <For each={props.data}>{(file) => <p>{file.fileName}</p>}</For>
  ),
}));

import type { Instance } from '@/features/instance';

import { ContentTab } from '../ContentTab';

const calls = deferredCalls(commands.listContent);
const queryTest = setupQueryTest();

const instance = {
  id: 'a',
  loader: 'fabric',
  installStage: 'installed',
} as Instance;

const mount = () => queryTest.mount(() => <ContentTab instance={instance} />);

describe('ContentTab', () => {
  it('should_show_a_skeleton_and_not_that_there_is_no_content_before_the_answer', async () => {
    const { container } = mount();

    expect(container.textContent).toBe('');
    await waitUntil(() => expect(hasSkeleton(container)).toBe(true));
    expect(container.textContent).toBe('');

    await calls.answer(0, {});
    await waitUntil(() =>
      expect(container.textContent).toContain('installed content'),
    );
    expect(hasSkeleton(container)).toBe(false);
    queryTest.expectNothingLeaked();
  });

  it('should_offer_a_retry_when_the_first_load_fails', async () => {
    const { container } = mount();

    await calls.fail(0);
    await waitUntil(() => expect(alert(container)).not.toBeNull());

    retryButton(container).click();
    await calls.answer(1, { 'mods/one.jar': { fileName: 'one.jar' } });
    await waitUntil(() => expect(container.textContent).toBe('one.jar'));
    queryTest.expectNothingLeaked();
  });

  it('should_keep_the_contents_through_a_refetch_and_its_failure', async () => {
    const { client, container } = mount();

    await calls.answer(0, { 'mods/one.jar': { fileName: 'one.jar' } });
    await waitUntil(() => expect(container.textContent).toBe('one.jar'));

    const refetch = client.refetchQueries();
    await waitUntil(() => expect(calls.count).toBe(2));
    expect(container.textContent).toBe('one.jar');

    await calls.fail(1);
    await refetch;
    expect(container.textContent).toBe('one.jar');
    queryTest.expectNothingLeaked();
  });
});
