import { describe, expect, it, vi } from 'vitest';

import {
  ColorModeProvider,
  markPageFlight,
  ThemeProvider,
} from '@/features/appearance';
import { renderWithLanguage } from '@/test/renderWithLanguage';
import { waitUntil } from '@/test/waitUntil';

import { PageFlightsEntry } from '../PageFlightsEntry';

vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({ setTheme: () => Promise.resolve() }),
}));

const mount = () =>
  renderWithLanguage(() => (
    <ColorModeProvider>
      <ThemeProvider>
        <PageFlightsEntry />
      </ThemeProvider>
    </ColorModeProvider>
  ));

const toggle = (container: HTMLElement) =>
  container.querySelector<HTMLInputElement>('input[role="switch"]')!;

describe('PageFlightsEntry', () => {
  it('should_be_off_at_first_and_warn_about_the_crash', () => {
    const { host } = mount();

    expect(toggle(host).checked).toBe(false);
    expect(host.textContent).toContain('close or freeze');
    expect(host.textContent).not.toContain('Turned off');
  });

  it('should_say_it_was_turned_off_after_a_crash_until_it_is_turned_on', async () => {
    markPageFlight();
    const { host } = mount();

    await waitUntil(() => expect(host.textContent).toContain('Turned off'));
    expect(toggle(host).checked).toBe(false);

    toggle(host).click();

    await waitUntil(() => expect(toggle(host).checked).toBe(true));
    expect(host.textContent).not.toContain('Turned off');
  });
});
