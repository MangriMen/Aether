import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Toaster } from '@/shared/ui-kit';
import { settle } from '@/test/settle';
import { waitUntil } from '@/test/waitUntil';

import { askConfirmation } from '../askConfirmation';
import { useGlobalDialog } from '../globalDialog';
import { GlobalDialogRenderer } from '../GlobalDialogRenderer';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';

  const [, setStore] = useGlobalDialog();
  setStore((store) => {
    store.dialogs = {};
  });
  settle();
});

const ask = async (options?: { grantsAccess: boolean }) => {
  dispose = render(
    () => (
      <>
        <GlobalDialogRenderer />
        <Toaster />
      </>
    ),
    document.createElement('div'),
  );
  const answer = vi.fn();
  void askConfirmation({ header: 'Sure?', ...options }).then(answer);

  await waitUntil(() => expect(document.body.textContent).toContain('Sure?'));
  expect(answer).not.toHaveBeenCalled();

  return answer;
};

const pressEscape = () => {
  document.activeElement?.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
  );
};

const clickClose = () => {
  [...document.body.querySelectorAll('button')]
    .find((button) => button.textContent === 'Close')!
    .click();
};

describe('askConfirmation', () => {
  it.each([
    ['Escape', pressEscape],
    ['the close button', clickClose],
  ])('should_answer_no_when_closed_by_%s', async (_, close) => {
    const answer = await ask();

    close();

    await waitUntil(() => expect(answer).toHaveBeenCalledWith(false));
  });

  it.each([true, false])(
    'should_put_the_toasts_out_of_reach_only_when_it_grants_access_(%s)',
    async (grantsAccess) => {
      await ask({ grantsAccess });

      expect(document.querySelector('[role="region"][inert]') !== null).toBe(
        grantsAccess,
      );
    },
  );
});
