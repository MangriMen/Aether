import { describe, expect, it } from 'vitest';

import { LOCALES } from '@/shared/i18n';
import { renderWithLanguage } from '@/test/renderWithLanguage';

import { TimePlayed } from '../TimePlayed';

describe('TimePlayed and the language', () => {
  it('should_follow_a_change_of_language_while_shown', () => {
    const { host, switchTo } = renderWithLanguage(() => (
      <TimePlayed lastPlayed='2026-01-05T12:00:00Z' timePlayed={305} />
    ));
    expect(host.textContent).toContain('5 minutes');

    switchTo(LOCALES.Ru);

    expect(host.textContent).toContain('5 минут');
    expect(host.textContent).not.toContain('minutes');
  });
});
