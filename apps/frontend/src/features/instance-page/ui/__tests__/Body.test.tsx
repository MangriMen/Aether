import { createRouter, memoryHistory, useLocation } from '@solidjs/router';
import { describe, expect, it, vi } from 'vitest';

import { renderWithLanguage } from '@/test/renderWithLanguage';
import { waitUntil } from '@/test/waitUntil';

vi.mock('@/features/instance-logs', () => ({
  InstanceLogsTab: () => <div>logs-tab</div>,
}));
vi.mock('../ContentTab', () => ({ ContentTab: () => <div>content-tab</div> }));

import { Body } from '../Body';

const Page = () => {
  const location = useLocation();

  return (
    <>
      <span data-testid='url'>{`${location.pathname}${location.search}`}</span>
      <Body instance={{ id: 'a' } as never} />
    </>
  );
};

describe('Body', () => {
  it('should_open_the_logs_the_url_asks_for_and_drop_the_request', async () => {
    const history = memoryHistory('/instances/a?tab=logs');
    const Router = createRouter({
      history,
      routes: [{ path: '/instances/:id', component: Page }],
    });

    const { host } = renderWithLanguage(() => <Router />);

    await waitUntil(() => expect(host.textContent).toContain('logs-tab'));
    await waitUntil(() =>
      expect(host.querySelector('[data-testid="url"]')?.textContent).toBe(
        '/instances/a',
      ),
    );
    expect(host.textContent).toContain('logs-tab');
    expect(host.textContent).not.toContain('content-tab');
  });

  it('should_switch_to_the_logs_when_the_page_is_already_open', async () => {
    const history = memoryHistory('/instances/a');
    const Router = createRouter({
      history,
      routes: [{ path: '/instances/:id', component: Page }],
    });

    const { host } = renderWithLanguage(() => <Router />);
    await waitUntil(() => expect(host.textContent).toContain('content-tab'));

    history.set({ value: '/instances/a?tab=logs' });

    await waitUntil(() => expect(host.textContent).toContain('logs-tab'));
    expect(host.textContent).not.toContain('content-tab');
  });
});
