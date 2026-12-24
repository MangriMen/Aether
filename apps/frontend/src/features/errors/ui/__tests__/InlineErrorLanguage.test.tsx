import { describe, expect, it } from 'vitest';

import { LOCALES } from '@/shared/i18n';
import { renderWithLanguage } from '@/test/renderWithLanguage';

import { InlineError } from '../InlineError';

describe('InlineError and the language', () => {
  it('should_change_the_duration_together_with_the_message', () => {
    const error = {
      type: 'java',
      payload: {
        code: 'PROPERTIES_TIMEOUT',
        payload: { path: '/jre/bin/java', seconds: 15 },
      },
    };
    const { host, switchTo } = renderWithLanguage(() => (
      <InlineError error={error} fallback='fallback text' />
    ));
    expect(host.textContent).toContain('15 seconds');

    switchTo(LOCALES.Ru);

    expect(host.textContent).toContain('15 секунд');
    expect(host.textContent).not.toContain('seconds');
  });
});
