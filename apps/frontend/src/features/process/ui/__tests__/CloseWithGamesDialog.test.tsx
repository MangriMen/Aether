import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import {
  dismissDialogsWithoutUrl,
  GlobalDialogRenderer,
} from '@/shared/dialogs';
import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';
import { deferred } from '@/test/deferred';
import { renderWithLanguage } from '@/test/renderWithLanguage';
import { letMutationsRun, waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  quitApp: vi.fn(),
  setCloseConfirmationReady: vi.fn(),
}));

const events = vi.hoisted(() => ({ listen: vi.fn(), unlisten: vi.fn() }));

const showError = vi.hoisted(() => vi.fn());

vi.mock('@/platform/ipc', () => ({ applicationCommands: commands }));
vi.mock('@tauri-apps/api/event', () => ({ listen: events.listen }));
vi.mock('@/features/errors', () => ({ showError }));

import { CloseWithGamesDialog } from '../CloseWithGamesDialog';

const EVENT = 'aether://close-confirmation-requested';
const TITLE = 'Close the launcher?';

/** What the backend sends when it holds the close of the window. */
let requestClose: () => void;

const mount = () => {
  renderWithLanguage(() => (
    <>
      <CloseWithGamesDialog />
      <GlobalDialogRenderer />
    </>
  ));
};

const mountListening = async () => {
  mount();
  await waitUntil(() =>
    expect(commands.setCloseConfirmationReady).toHaveBeenCalledWith(true),
  );
};

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');

const button = (name: string) =>
  [...dialog()!.querySelectorAll('button')].find(
    (element) => element.textContent === name,
  )!;

const ask = async () => {
  requestClose();
  flush();
  await waitUntil(() => expect(dialog()?.textContent).toContain(TITLE));
};

beforeEach(() => {
  commands.quitApp.mockReset().mockResolvedValue(undefined);
  commands.setCloseConfirmationReady.mockReset().mockResolvedValue(undefined);
  events.unlisten.mockReset();
  events.listen
    .mockReset()
    .mockImplementation((name: string, handler: () => void) => {
      if (name === EVENT) {
        requestClose = handler;
      }

      return Promise.resolve(events.unlisten);
    });
  showError.mockReset();
  dismissDialogsWithoutUrl();
});

describe('CloseWithGamesDialog', () => {
  it('should_tell_the_backend_it_is_ready_only_once_it_listens', async () => {
    const listening = deferred<() => void>();
    events.listen.mockReturnValue(listening.promise);
    mount();
    await letMutationsRun();

    expect(events.listen).toHaveBeenCalledWith(EVENT, expect.any(Function));
    expect(commands.setCloseConfirmationReady).not.toHaveBeenCalled();

    listening.resolve(events.unlisten);

    await waitUntil(() =>
      expect(commands.setCloseConfirmationReady.mock.calls).toEqual([[true]]),
    );
    expect(dialog()).toBeNull();
  });

  it('should_close_the_launcher_once_the_user_agrees', async () => {
    await mountListening();
    await ask();
    expect(commands.quitApp).not.toHaveBeenCalled();

    button('Close the launcher').click();

    await waitUntil(() => expect(commands.quitApp).toHaveBeenCalledOnce());
    await waitUntil(() => expect(dialog()).toBeNull());
  });

  it.each([
    ['Cancel', () => button('Cancel').click()],
    [
      'Escape',
      () =>
        dialog()!.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
        ),
    ],
  ])(
    'should_keep_the_launcher_open_on_%s_and_ask_again_next_time',
    async (_way, backOut) => {
      await mountListening();
      await ask();

      backOut();

      await waitUntil(() => expect(dialog()).toBeNull());
      await letMutationsRun();
      expect(commands.quitApp).not.toHaveBeenCalled();

      await ask();
    },
  );

  it('should_report_a_launcher_that_could_not_be_closed', async () => {
    const error = new Error('refused');
    commands.quitApp.mockRejectedValue(error);
    await mountListening();
    await ask();

    button('Close the launcher').click();

    await waitUntil(() =>
      expect(showError).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Failed to close the launcher',
          err: error,
        }),
      ),
    );
  });
});

describe('CloseWithGamesDialog removed from the page', () => {
  /** Mounted apart, so that the test can remove it. */
  const mountRemovable = () => {
    const host = document.createElement('div');
    document.body.append(host);
    const dispose = render(
      () => (
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <CloseWithGamesDialog />
        </I18nProvider>
      ),
      host,
    );
    onTestFinished(() => host.remove());

    return dispose;
  };

  it('should_stop_listening_and_tell_the_backend', async () => {
    const dispose = mountRemovable();
    await waitUntil(() =>
      expect(commands.setCloseConfirmationReady).toHaveBeenCalledWith(true),
    );

    dispose();

    await waitUntil(() =>
      expect(commands.setCloseConfirmationReady).toHaveBeenLastCalledWith(
        false,
      ),
    );
    expect(events.unlisten).toHaveBeenCalledOnce();
  });

  it('should_not_claim_to_be_ready_when_removed_before_it_listens', async () => {
    const listening = deferred<() => void>();
    events.listen.mockReturnValue(listening.promise);
    const dispose = mountRemovable();
    await waitUntil(() => expect(events.listen).toHaveBeenCalled());

    dispose();
    listening.resolve(events.unlisten);

    await waitUntil(() => expect(events.unlisten).toHaveBeenCalledOnce());
    await letMutationsRun();
    expect(commands.setCloseConfirmationReady.mock.calls).toEqual([[false]]);
  });
});
