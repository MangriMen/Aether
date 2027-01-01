import { createRouter } from '@solidjs/router';
import { render } from '@solidjs/web';
import { QueryClientProvider } from '@tanstack/solid-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { settingsCache } from '@/features/settings';
import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';
import { newQueryClient } from '@/test/queryTest';
import { settle } from '@/test/settle';
import { waitUntil } from '@/test/waitUntil';

vi.mock('@/features/settings', async (importActual) => ({
  ...(await importActual<Record<string, unknown>>()),
  useDeveloperMode: () => [() => false],
  VersionInfo: () => null,
}));
vi.mock('@/features/update', () => ({ UpdateBadge: () => null }));
vi.mock('../settingsTabs', () => {
  const Icon = () => null;

  return {
    SETTINGS_TABS_DEFINITION: ['appearance', 'storage'].map((value) => ({
      value,
      label: value,
      icon: Icon,
      component: (props: object) => <div {...props}>pane of {value}</div>,
    })),
  };
});

import { SettingsDialog } from '../SettingsDialog';

let dispose: (() => void) | undefined;

// The real history of the window, as in the dialog URL bridge tests.
const mount = (url: string) => {
  window.history.replaceState(null, '', url);
  Object.defineProperty(performance, 'getEntriesByType', {
    configurable: true,
    value: () => [],
  });

  const Router = createRouter({ routes: [{ path: '/' }] });
  const client = newQueryClient();

  dispose = render(
    () => (
      <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
        <QueryClientProvider client={client}>
          <Router>{() => <SettingsDialog open />}</Router>
        </QueryClientProvider>
      </I18nProvider>
    ),
    document.body,
  );
  settle();
};

const tab = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="tab"]')].find(
    (element) => element.textContent === name,
  )!;

const panel = () =>
  document.querySelector('[role="tabpanel"]')?.textContent ?? '';

const { appearance, storage } = LOCALE_RESOURCES.en.settings.tab;

beforeEach(() => {
  vi.spyOn(settingsCache.prefetch, 'maxRam').mockResolvedValue();
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('settings tabs and the URL', () => {
  it('should_focus_the_selected_tab_when_the_dialog_opens', async () => {
    mount('/?modal=settings&tab=storage');

    // Not the first one, nor the button above the tabs.
    await waitUntil(() => expect(document.activeElement).toBe(tab(storage)));
  });

  it('shows the tab named in the URL', async () => {
    mount('/?modal=settings&tab=storage');

    await waitUntil(() => expect(panel()).toBe('pane of storage'));
    expect(tab(storage).getAttribute('aria-selected')).toBe('true');
  });

  it('writes the chosen tab to the URL without a new history entry', async () => {
    mount('/?modal=settings&tab=appearance');
    await waitUntil(() => expect(panel()).toBe('pane of appearance'));
    const { length } = window.history;

    tab(storage).click();

    await waitUntil(() =>
      expect(window.location.search).toContain('tab=storage'),
    );
    await waitUntil(() => expect(panel()).toBe('pane of storage'));
    expect(window.history).toHaveLength(length);

    tab(appearance).click();

    await waitUntil(() =>
      expect(window.location.search).toContain('tab=appearance'),
    );
  });
});
