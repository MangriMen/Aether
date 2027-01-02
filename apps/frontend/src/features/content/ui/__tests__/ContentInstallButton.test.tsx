import { createSignal } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import { ContentInstallButton } from '../ContentInstallButton';

const queryTest = setupQueryTest();

// A native `disabled` drops the focus in a browser, which the test DOM does not do, so the
// attribute is checked beside the focus.
const mountFocused = () => {
  const [isLoading, setIsLoading] = createSignal(false);
  const [isInstalling, setIsInstalling] = createSignal(false);
  const onClick = vi.fn();

  const { container } = queryTest.mount(() => (
    <ContentInstallButton
      isInstalled={false}
      isLoading={isLoading()}
      isInstalling={isInstalling()}
      onClick={onClick}
    />
  ));
  const button = container.querySelector('button')!;
  button.focus();

  return { button, onClick, setIsLoading, setIsInstalling };
};

const waitUntilBlocked = (button: HTMLButtonElement) =>
  waitUntil(() => expect(button.getAttribute('aria-disabled')).toBe('true'));

describe('ContentInstallButton', () => {
  it('should_keep_the_focus_when_asking_what_fits_before_the_install_dialog', async () => {
    const { button, setIsLoading } = mountFocused();

    setIsLoading(true);

    await waitUntilBlocked(button);

    expect(button.disabled).toBe(false);
    expect(document.activeElement).toBe(button);
  });

  it('should_keep_the_focus_and_ignore_presses_when_the_install_is_running', async () => {
    const { button, onClick, setIsInstalling } = mountFocused();

    setIsInstalling(true);
    await waitUntilBlocked(button);
    button.click();

    expect(button.disabled).toBe(false);
    expect(document.activeElement).toBe(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});
