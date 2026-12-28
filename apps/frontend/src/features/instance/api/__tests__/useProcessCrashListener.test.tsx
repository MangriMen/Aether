import { createRouter, memoryHistory, useLocation } from '@solidjs/router';
import { flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import { Toaster } from '@/shared/ui-kit';
import { renderWithLanguage } from '@/test/renderWithLanguage';
import { waitUntil } from '@/test/waitUntil';

const events = vi.hoisted(() => ({
  callback: undefined as ((event: unknown) => void) | undefined,
}));

vi.mock('@/features/process', () => ({
  useProcessEventListener: (callback: (event: unknown) => void) => {
    events.callback = callback;
  },
}));
vi.mock('../useInstanceName', () => ({
  useInstanceName: () => () => Promise.resolve('My pack'),
}));

import { useProcessCrashListener } from '../useProcessCrashListener';

const Listener = () => {
  useProcessCrashListener();
  const location = useLocation();

  return (
    <>
      <span data-testid='url'>{`${location.pathname}${location.search}`}</span>
      <Toaster />
    </>
  );
};

const mount = () => {
  const Router = createRouter({
    history: memoryHistory('/'),
    routes: [{ path: '*', component: Listener }],
  });

  return renderWithLanguage(() => <Router />);
};

const button = (name: string) =>
  [...document.body.querySelectorAll('button')].find(
    (element) => element.textContent === name,
  );

describe('useProcessCrashListener', () => {
  it('should_name_the_instance_and_open_its_logs', async () => {
    const { host, switchTo } = mount();
    await waitUntil(() => expect(events.callback).toBeDefined());

    events.callback?.({
      event: 'finished',
      crashed: true,
      exitCode: 1,
      instanceId: 'a',
    });
    flush();

    await waitUntil(() =>
      expect(document.body.textContent).toContain('My pack'),
    );
    switchTo('ru');
    await waitUntil(() => expect(button('Открыть логи')).toBeDefined());

    button('Открыть логи')?.click();

    await waitUntil(() =>
      expect(host.querySelector('[data-testid="url"]')?.textContent).toBe(
        '/instances/a?tab=logs',
      ),
    );
  });

  it('should_show_no_crash_toast_after_a_normal_exit', async () => {
    mount();
    await waitUntil(() => expect(events.callback).toBeDefined());

    const finish = (crashed: boolean, exitCode: number) => {
      events.callback?.({
        event: 'finished',
        crashed,
        exitCode,
        instanceId: 'a',
      });
      flush();
    };

    finish(false, 0);
    finish(true, 7);

    // Toasts are shown in the order of the events: the later crash bounds the wait.
    await waitUntil(() =>
      expect(document.body.textContent).toContain('(code 7)'),
    );
    expect(document.body.textContent).not.toContain('(code 0)');
  });
});
