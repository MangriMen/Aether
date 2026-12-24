import type { Component } from 'solid-js';

import { describe, expect, it } from 'vitest';

import { LOCALES } from '@/shared/i18n';
import { renderWithLanguage } from '@/test/renderWithLanguage';

import { createContentVersionsColumns } from '../createContentVersionsColumns';

describe('the publication date in the versions table', () => {
  it('should_follow_a_change_of_language_while_shown', () => {
    const column = createContentVersionsColumns().find(
      (c) => 'accessorKey' in c && c.accessorKey === 'datePublished',
    )!;
    const Cell = column.cell as Component<{ getValue: () => string }>;
    const published = new Date(Date.now() - 3 * 86_400_000).toISOString();
    const { host, switchTo } = renderWithLanguage(() => (
      <Cell getValue={() => published} />
    ));
    expect(host.textContent).toBe('3 days ago');

    switchTo(LOCALES.Ru);

    expect(host.textContent).toBe('3 дня назад');
  });
});
