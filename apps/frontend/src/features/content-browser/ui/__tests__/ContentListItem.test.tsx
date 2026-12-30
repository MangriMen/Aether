import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ContentItem } from '@/features/content';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

import { ContentListItem } from '../ContentListItem';

vi.mock('@/features/content', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useContentHrefParams: () => () => ({}),
  useContentItemActions: () => ({
    isInstalled: () => false,
    isInstalling: () => false,
    isPrefetching: () => false,
    misfit: () => undefined,
    requestInstall: vi.fn(),
  }),
}));

let dispose: (() => void) | undefined;

const mount = (fields: Partial<ContentItem>) => {
  const item = {
    id: 'sodium',
    name: 'Sodium',
    description: 'Fast rendering',
    author: 'jelly',
    iconUrl: '',
    contentType: 'mod',
    categories: [],
    loaders: [],
    gameVersions: [],
    ...fields,
  } as unknown as ContentItem;

  const container = document.createElement('div');
  document.body.append(container);

  dispose = render(
    () => (
      <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
        <ContentListItem item={item} />
      </I18nProvider>
    ),
    container,
  );

  return container;
};

const tags = (container: HTMLElement) =>
  [...container.querySelectorAll('li')].map((tag) => tag.textContent);

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('ContentListItem', () => {
  it('should_show_the_catalog_fields_of_the_item', () => {
    const container = mount({
      downloads: '9400000',
      dateUpdated: new Date().toISOString(),
      loaders: ['fabric', 'neoforge'],
      gameVersions: ['1.20.1', '1.21.4', '25w02a'],
      categories: ['game-mechanics', 'made-up_kind'],
    });

    expect(tags(container)).toEqual([
      'Fabric',
      'NeoForge',
      '1.20.1–1.21.4',
      'Game mechanics',
      'Made up kind',
    ]);
    expect(container.textContent).toContain('Downloads: 9.4M');
    expect(container.textContent).toContain('a few seconds ago');
  });

  it('should_open_the_project_from_its_date_without_a_tab_stop', () => {
    const container = mount({ dateUpdated: new Date().toISOString() });

    const [title, date] = container.querySelectorAll('a');

    expect(date!.getAttribute('href')).toBe(title!.getAttribute('href'));
    expect(date!.tabIndex).toBe(-1);
    expect(date!.getAttribute('aria-hidden')).toBe('true');
    expect(date!.parentElement!.textContent).toBe('Updated: a few seconds ago');
  });

  it('should_leave_no_empty_labels_when_the_source_has_no_catalog_fields', () => {
    const container = mount({});

    expect(tags(container)).toEqual([]);
    expect(container.textContent).not.toContain('Downloads');
    expect(container.textContent).toBe(
      'Sodium' + 'by jelly' + 'Fast rendering' + 'Install',
    );
  });
});
