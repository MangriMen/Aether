import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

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

const ask = async () => {
  dispose = render(
    () => <GlobalDialogRenderer />,
    document.createElement('div'),
  );
  const answer = vi.fn();
  void askConfirmation({ header: 'Sure?' }).then(answer);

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
});
