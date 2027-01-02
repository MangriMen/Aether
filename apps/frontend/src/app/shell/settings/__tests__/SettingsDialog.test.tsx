import type { JSX } from '@solidjs/web';

import { render } from '@solidjs/web';
import { createRoot, createSignal, flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SettingsTab } from '@/features/settings';

const url = vi.hoisted(() => ({
  tab: undefined as (() => SettingsTab | undefined) | undefined,
}));

vi.mock('@/features/settings', async (importActual) => ({
  ...(await importActual<Record<string, unknown>>()),
  useSettingsSearchParams: () => ({
    params: () => ({ tab: url.tab?.() }),
    setParams: vi.fn(),
  }),
}));
vi.mock('@/shared/i18n', () => ({
  useTranslation: () => [{ t: (key: string) => key }],
}));
vi.mock('@/shared/ui-kit', () => {
  const Pass = (props: { children?: JSX.Element }) => <>{props.children}</>;

  return {
    Dialog: Pass,
    DialogContent: Pass,
    DialogTitle: Pass,
    IconButton: () => null,
  };
});
vi.mock('@/shared/settings-layout', () => ({
  focusSelectedTab: vi.fn(),
  SettingsTabsProvider: (props: { children?: JSX.Element }) => (
    <>{props.children}</>
  ),
  SettingsTabsHeader: (props: { children?: JSX.Element }) => (
    <>{props.children}</>
  ),
}));
vi.mock('../SettingsView', () => ({
  SettingsView: (props: { tab?: SettingsTab }) => (
    <span data-testid='tab'>{props.tab ?? 'default'}</span>
  ),
}));

import { SettingsDialog } from '../SettingsDialog';

let dispose: (() => void) | undefined;

const mount = (tab: SettingsTab | undefined) => {
  const [urlTab, setUrlTab] = createRoot(() =>
    createSignal<SettingsTab | undefined>(tab),
  );
  url.tab = urlTab;

  const container = document.createElement('div');
  document.body.append(container);
  dispose = render(() => <SettingsDialog open />, container);
  flush();

  const shownTab = () =>
    container.querySelector('[data-testid="tab"]')?.textContent;

  return { setUrlTab, shownTab };
};

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('SettingsDialog', () => {
  it('should_keep_the_last_tab_while_closing_clears_it_from_the_url', () => {
    const { setUrlTab, shownTab } = mount(SettingsTab.Update);

    expect(shownTab()).toBe(SettingsTab.Update);

    setUrlTab(undefined);
    flush();

    expect(shownTab()).toBe(SettingsTab.Update);
  });

  it('should_show_the_default_tab_when_opened_without_one', () => {
    const { setUrlTab, shownTab } = mount(undefined);

    expect(shownTab()).toBe('default');

    setUrlTab(SettingsTab.Java);
    flush();

    expect(shownTab()).toBe(SettingsTab.Java);
  });
});
