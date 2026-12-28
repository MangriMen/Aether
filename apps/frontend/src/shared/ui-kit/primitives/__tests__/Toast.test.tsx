import { render } from '@solidjs/web';
import { createSignal, flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { closeToast, showToast, Toaster } from '../Toast';

let dispose: (() => void) | undefined;

const mount = () => {
  dispose = render(() => <Toaster />, document.body);
};

const closeButton = () =>
  document.querySelector<HTMLButtonElement>('[role="status"] button');

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('showToast', () => {
  it('should_change_the_text_of_a_shown_toast_when_what_its_functions_read_changes', async () => {
    const [language, setLanguage] = createSignal('en');
    mount();

    const id = showToast({
      title: () => `title ${language()}`,
      description: () => `description ${language()}`,
      persistent: true,
    });
    await expect
      .poll(() => document.body.textContent)
      .toContain('description en');

    setLanguage('ru');
    flush();

    expect(document.body.textContent).toContain('title ru');
    expect(document.body.textContent).toContain('description ru');
    closeToast(id);
  });

  it('should_tell_when_the_user_closes_the_toast', async () => {
    mount();
    const onDismiss = vi.fn();

    showToast({ description: 'update ready', persistent: true, onDismiss });
    await expect.poll(closeButton).not.toBeNull();
    closeButton()!.click();

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('should_not_tell_when_the_toast_is_closed_by_the_code', async () => {
    mount();
    const onDismiss = vi.fn();

    const id = showToast({
      description: 'update ready',
      persistent: true,
      onDismiss,
    });
    await expect.poll(closeButton).not.toBeNull();
    closeToast(id);
    await expect.poll(closeButton).toBeNull();

    expect(onDismiss).not.toHaveBeenCalled();
  });
});
