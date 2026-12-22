import { createSignal, flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitForText } from '@/test/waitUntil';

import type { Java } from '../../model/java';

const testJre = vi.hoisted(() => vi.fn());

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    javaCommands: { ...original.javaCommands, testJre },
  };
});

import { JavaVersionStatusButton } from '../JavaVersionStatusButton';

const tests = deferredCalls<Java>(testJre);
const queryTest = setupQueryTest();

const JAVA_21 = { majorVersion: 21 } as Java;

const mount = () => {
  const [path, setPath] = createSignal('C:/old/javaw.exe');
  const { container } = queryTest.mount(() => (
    <JavaVersionStatusButton majorVersion={21} path={path()} />
  ));

  return {
    container,
    click: () => container.querySelector('button')!.click(),
    changePath: () => {
      setPath('C:/new/javaw.exe');
      flush();
    },
  };
};

describe('JavaVersionStatusButton', () => {
  it('should_offer_a_test_again_when_the_tested_path_changes', async () => {
    const { container, click, changePath } = mount();

    click();
    await tests.answer(0, JAVA_21);
    await waitForText(container, 'Valid');

    changePath();

    await waitForText(container, 'Test');
    expect(container.textContent).not.toContain('Valid');
  });

  it('should_ignore_the_answer_when_the_path_changed_during_the_test', async () => {
    const { container, click, changePath } = mount();

    click();
    await vi.waitFor(() => expect(tests.count).toBe(1));
    changePath();
    await tests.answer(0, JAVA_21);
    // Lets the answer reach the button: nothing on screen tells that it did.
    await new Promise((resolve) => setTimeout(resolve));
    flush();

    expect(container.textContent).toBe('Test');
    // No cooldown for an answer nobody sees: the new path can be tested at once.
    expect(container.querySelector('button')!.disabled).toBe(false);
  });
});
