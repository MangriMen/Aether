import type { JSX } from '@solidjs/web';

import { describe, expect, it, vi } from 'vitest';

import { LOCALES } from '@/shared/i18n';
import { renderWithLanguage } from '@/test/renderWithLanguage';

import { TimePlayed } from '../TimePlayed';

// The date is in the tooltip, which is not on the page until hovered: here its text always is.
vi.mock('@/shared/ui-kit', () => ({
  CombinedTooltip: (props: { label: JSX.Element; children: JSX.Element }) => (
    <>
      {props.label} | {props.children}
    </>
  ),
}));

describe('TimePlayed and the language', () => {
  it('should_follow_a_change_of_language_while_shown', () => {
    const { host, switchTo } = renderWithLanguage(() => (
      <TimePlayed lastPlayed='2026-01-05T12:00:00Z' timePlayed={305} />
    ));
    expect(host.textContent).toContain('January 5, 2026');
    expect(host.textContent).toContain('5 minutes');

    switchTo(LOCALES.Ru);

    expect(host.textContent).toContain('5 января 2026');
    expect(host.textContent).toContain('5 минут');
  });
});
