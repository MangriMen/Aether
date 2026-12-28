import { createRouter, memoryHistory, useLocation } from '@solidjs/router';
import { createSignal, flush } from 'solid-js';
import { describe, expect, it } from 'vitest';

import { Dialog, DialogContent } from '@/shared/ui-kit';
import { renderWithLanguage } from '@/test/renderWithLanguage';
import { waitUntil } from '@/test/waitUntil';

import { BackForwardButtons } from '../BackForwardButtons';

let openDialog: () => void;

const Page = () => {
  const location = useLocation();
  const [open, setOpen] = createSignal(false);
  openDialog = () => setOpen(true);

  return (
    <>
      <span data-testid='url'>{location.pathname}</span>
      <BackForwardButtons />
      <Dialog open={open()} onOpenChange={setOpen}>
        <DialogContent>a dialog</DialogContent>
      </Dialog>
    </>
  );
};

const mount = () => {
  const history = memoryHistory('/');
  history.set({ value: '/page' });
  const Router = createRouter({
    history,
    routes: [{ path: '*', component: Page }],
  });
  const { host } = renderWithLanguage(() => <Router />);

  return {
    path: () => host.querySelector('[data-testid="url"]')?.textContent,
    press: (name: string) =>
      host
        .querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!
        .click(),
  };
};

describe('BackForwardButtons', () => {
  it('should_step_through_the_history', async () => {
    const { path, press } = mount();
    await waitUntil(() => expect(path()).toBe('/page'));

    press('Go back');
    await waitUntil(() => expect(path()).toBe('/'));

    press('Go forward');
    await waitUntil(() => expect(path()).toBe('/page'));
  });

  it('should_close_the_dialog_on_top_before_leaving_the_page_on_back', async () => {
    const { path, press } = mount();
    await waitUntil(() => expect(path()).toBe('/page'));
    openDialog();
    flush();
    await waitUntil(() =>
      expect(document.body.textContent).toContain('a dialog'),
    );

    press('Go back');

    await waitUntil(() =>
      expect(document.body.textContent).not.toContain('a dialog'),
    );
    expect(path()).toBe('/page');

    press('Go back');
    await waitUntil(() => expect(path()).toBe('/'));
  });
});
