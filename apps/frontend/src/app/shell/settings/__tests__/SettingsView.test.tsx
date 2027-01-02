import { render } from '@solidjs/web';
import { QueryClientProvider } from '@tanstack/solid-query';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { settingsCache, SettingsTab } from '@/features/settings';
import { SettingsTabsProvider } from '@/shared/settings-layout';
import { newQueryClient } from '@/test/queryTest';

const developerMode = vi.hoisted(() => ({ enabled: false }));

vi.mock('@/features/settings', async (importActual) => ({
  ...(await importActual<Record<string, unknown>>()),
  useDeveloperMode: () => [() => developerMode.enabled],
  VersionInfo: () => null,
}));
vi.mock('@/features/update', () => ({
  UpdateBadge: () => <i data-testid='update-badge' />,
}));
vi.mock('@/shared/i18n', () => ({
  useTranslation: () => [{ t: (key: string) => key }],
}));
vi.mock('../settingsTabs', () => {
  const Icon = () => null;
  const Pane = () => null;

  return {
    SETTINGS_TABS_DEFINITION: ['appearance', 'update', 'experimental'].map(
      (value) => ({
        value,
        label: value,
        icon: Icon,
        component: Pane,
      }),
    ),
  };
});

import { SettingsView } from '../SettingsView';

let dispose: (() => void) | undefined;

const mount = (onChangeTab?: (tab: SettingsTab) => void) => {
  const client = newQueryClient();
  const container = document.createElement('div');
  document.body.append(container);
  dispose = render(
    () => (
      <QueryClientProvider client={client}>
        <SettingsTabsProvider>
          <SettingsView onChangeTab={onChangeTab} />
        </SettingsTabsProvider>
      </QueryClientProvider>
    ),
    container,
  );
  flush();

  const tabs = () => [...container.querySelectorAll('[role="tab"]')];

  return { client, tabs };
};

const prefetchMaxRam = () =>
  vi.spyOn(settingsCache.prefetch, 'maxRam').mockResolvedValue();

afterEach(() => {
  dispose?.();
  dispose = undefined;
  developerMode.enabled = false;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('SettingsView', () => {
  it('should_prefetch_the_maximum_memory_when_mounted', async () => {
    const prefetch = prefetchMaxRam();

    const { client } = mount();

    await vi.waitFor(() => expect(prefetch).toHaveBeenCalledWith(client));
  });

  it('should_select_the_default_tab_without_reporting_a_change_when_mounted', async () => {
    prefetchMaxRam();
    const onChangeTab = vi.fn();

    const { tabs } = mount(onChangeTab);

    await vi.waitFor(() =>
      expect(tabs()[0]?.getAttribute('aria-selected')).toBe('true'),
    );
    expect(onChangeTab).not.toHaveBeenCalled();
  });

  it('should_report_the_tab_the_user_picks', async () => {
    prefetchMaxRam();
    const onChangeTab = vi.fn();
    const { tabs } = mount(onChangeTab);
    await vi.waitFor(() =>
      expect(tabs()[0]?.getAttribute('aria-selected')).toBe('true'),
    );

    tabs()[1]!.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        button: 0,
        pointerType: 'mouse',
      }),
    );
    (tabs()[1] as HTMLElement).click();

    await vi.waitFor(() =>
      expect(onChangeTab).toHaveBeenCalledExactlyOnceWith(SettingsTab.Update),
    );
  });

  it('should_hide_the_experimental_tab_outside_developer_mode', () => {
    prefetchMaxRam();

    const { tabs } = mount();

    expect(tabs().map((tab) => tab.textContent)).toEqual([
      `settings.tab.${SettingsTab.Appearance}`,
      `settings.tab.${SettingsTab.Update}`,
    ]);
  });

  it('should_put_the_update_badge_on_the_update_tab_only', () => {
    prefetchMaxRam();

    const { tabs } = mount();

    expect(
      tabs().map((tab) => !!tab.querySelector('[data-testid="update-badge"]')),
    ).toEqual([false, true]);
  });

  it('should_show_the_experimental_tab_in_developer_mode', () => {
    prefetchMaxRam();
    developerMode.enabled = true;

    const { tabs } = mount();

    expect(tabs().map((tab) => tab.textContent)).toEqual([
      `settings.tab.${SettingsTab.Appearance}`,
      `settings.tab.${SettingsTab.Update}`,
      `settings.tab.${SettingsTab.Experimental}`,
    ]);
  });
});
