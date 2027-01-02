import type { JSX } from '@solidjs/web';

import { createSignal, flush, Show } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { AppSettingsDto } from '@/platform/bindings/settings';
import type * as Ipc from '@/platform/ipc';

import {
  alert,
  deferredCalls,
  hasSkeleton,
  newQueryClient,
  retryButton,
  setupQueryTest,
} from '@/test/queryTest';
import { chooseOption } from '@/test/select';
import { waitForText, waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  getAppSettings: vi.fn<() => Promise<AppSettingsDto>>(),
  editAppSettings: vi.fn<(...args: unknown[]) => Promise<void>>(),
  listSystemFonts: vi.fn<() => Promise<string[]>>(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    settingsCommands: { ...original.settingsCommands, ...commands },
  };
});

const os = vi.hoisted(() => ({ platform: 'windows' }));

vi.mock('@tauri-apps/plugin-os', () => ({ platform: () => os.platform }));
vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({ setTheme: () => Promise.resolve() }),
}));

import {
  ColorModeProvider,
  ThemeProvider,
  useMicaUpdateListener,
  useTransparencyUpdateListener,
} from '@/features/appearance';
import { appSettingsCache, appSettingsQueries } from '@/features/settings';

import { AppearancePane } from '../AppearancePane';

const settingsCalls = deferredCalls(commands.getAppSettings);
const queryTest = setupQueryTest();
const { expectNothingLeaked } = queryTest;

const SETTINGS: AppSettingsDto = {
  actionOnInstanceLaunch: 'hide',
  isActualTransparent: true,
  transparent: true,
  windowEffect: 'mica_dark',
};

// As in the app: a fresh answer is not asked again by another observer.
const mount = (view: () => JSX.Element = () => <AppearancePane />) => {
  commands.listSystemFonts.mockResolvedValue([]);
  commands.editAppSettings.mockReset();
  commands.editAppSettings.mockResolvedValue(undefined);

  return queryTest.mount(
    () => (
      <ColorModeProvider>
        <ThemeProvider>{view()}</ThemeProvider>
      </ColorModeProvider>
    ),
    newQueryClient({ staleTime: 60_000 }),
  );
};

/** The control an entry labels with its title: a select, or what `selector` picks. */
const controlOf = <E extends Element = HTMLButtonElement>(
  container: HTMLElement,
  title: string,
  selector = 'button[aria-haspopup="listbox"]',
) => {
  const label = [...container.querySelectorAll('[id]')].find(
    (element) => element.textContent === title,
  );

  return label
    ? container.querySelector<E>(`${selector}[aria-labelledby~="${label.id}"]`)
    : null;
};

const transparencySwitch = (container: HTMLElement) =>
  controlOf<HTMLInputElement>(
    container,
    'Toggle window transparency',
    'input[role="switch"]',
  );

/** The titles of the entries that show a load error, in any order. */
const failedEntries = (container: HTMLElement) =>
  [...container.querySelectorAll('[role="alert"]')]
    .map((error) => {
      const titleId = error
        .closest('[aria-labelledby]')
        ?.getAttribute('aria-labelledby');

      return titleId ? document.getElementById(titleId)?.textContent : null;
    })
    .sort();

const BOTH_FAILED = [
  'Launcher behavior on game launch',
  'Toggle window transparency',
];

/** The button that opens the theme entry. */
const themeExpander = (container: HTMLElement) =>
  controlOf(
    container,
    'Color scheme',
    'button[aria-expanded]:not([aria-haspopup])',
  )!;

describe('AppearancePane', () => {
  // The chosen language is stored.
  afterEach(() => {
    localStorage.clear();
    os.platform = 'windows';
  });

  it.each([
    ['windows', false],
    ['macos', false],
    ['linux', true],
  ])(
    'should_offer_the_page_flights_switch_only_on_linux_on_%s',
    (platform, isOffered) => {
      os.platform = platform;
      const { container } = mount();

      expect(container.textContent?.includes('Flights between pages')).toBe(
        isOffered,
      );
    },
  );

  it('should_show_the_theme_at_once_and_the_app_settings_once_they_answer', async () => {
    const { container } = mount();

    expect(controlOf(container, 'Color scheme')).not.toBeNull();
    expect(hasSkeleton(container)).toBe(true);
    expect(transparencySwitch(container)).toBeNull();
    expect(controlOf(container, 'Launcher behavior on game launch')).toBeNull();

    await settingsCalls.answer(0, SETTINGS);

    await waitUntil(() => expect(transparencySwitch(container)).not.toBeNull());
    expect(transparencySwitch(container)!.checked).toBe(true);
    expect(
      controlOf(container, 'Launcher behavior on game launch')?.textContent,
    ).toContain('Hide');
    expect(hasSkeleton(container)).toBe(false);

    // The window effect opens with its entry, with the settings already there.
    controlOf(
      container,
      'Toggle window transparency',
      'button[aria-expanded]',
    )!.click();

    await waitUntil(() =>
      expect(controlOf(container, 'Window effect')?.textContent).toContain(
        'Mica',
      ),
    );
    expectNothingLeaked();
  });

  it('should_offer_a_retry_when_the_app_settings_fail_to_load', async () => {
    const { container } = mount();

    await settingsCalls.fail(0);

    await waitUntil(() =>
      expect(failedEntries(container)).toEqual(BOTH_FAILED),
    );
    expect(controlOf(container, 'Color scheme')).not.toBeNull();

    retryButton(container).click();
    await settingsCalls.answer(1, SETTINGS);

    await waitUntil(() => expect(failedEntries(container)).toEqual([]));
    expect(transparencySwitch(container)!.checked).toBe(true);
    expect(
      controlOf(container, 'Launcher behavior on game launch')?.textContent,
    ).toContain('Hide');
    expect(alert(container)).toBeNull();
    expectNothingLeaked();
  });

  it('should_offer_the_restart_by_the_current_settings_when_toggled_during_a_refetch', async () => {
    const { client, container } = mount();

    await settingsCalls.answer(0, SETTINGS);
    await waitUntil(() => expect(transparencySwitch(container)).not.toBeNull());

    void appSettingsCache.invalidate.get(client);
    await vi.waitFor(() => expect(settingsCalls.count).toBe(2));

    transparencySwitch(container)!.click();
    flush();

    await vi.waitFor(() =>
      expect(commands.editAppSettings.mock.calls[0]?.[0]).toEqual({
        transparent: false,
      }),
    );
    // The edit is done once the settings are fetched again: the refetch it cancelled and its own.
    const saved = { ...SETTINGS, transparent: false };

    await settingsCalls.answer(1, saved);
    await settingsCalls.answer(2, saved);
    // The window is transparent now, and turning it off needs a restart.
    await waitForText(document.body, 'Recreate window');
    expectNothingLeaked();
  });

  it('should_name_the_light_and_dark_theme_selects_apart', async () => {
    const { container } = mount();

    await settingsCalls.answer(0, SETTINGS);
    themeExpander(container).click();

    await waitUntil(() => {
      expect(controlOf(container, 'Light')).not.toBeNull();
      expect(controlOf(container, 'Dark')).not.toBeNull();
    });
    expect(controlOf(container, 'Light')).not.toBe(
      controlOf(container, 'Dark'),
    );
    expectNothingLeaked();
  });

  it('should_keep_the_theme_entry_closed_when_a_theme_is_picked', async () => {
    const { container } = mount();
    await settingsCalls.answer(0, SETTINGS);
    const select = controlOf(container, 'Color scheme')!;

    select.click();
    await chooseOption(select, 'System');

    await waitUntil(() => expect(select.textContent).toBe('System'));
    expect(themeExpander(container).getAttribute('aria-expanded')).toBe(
      'false',
    );
    expectNothingLeaked();
  });

  it('should_not_save_a_setting_when_the_language_changes', async () => {
    const { container } = mount();

    await settingsCalls.answer(0, SETTINGS);
    await waitUntil(() => expect(transparencySwitch(container)).not.toBeNull());
    controlOf(
      container,
      'Toggle window transparency',
      'button[aria-expanded]',
    )!.click();
    await waitUntil(() =>
      expect(controlOf(container, 'Window effect')).not.toBeNull(),
    );

    await chooseOption(controlOf(container, 'Language')!, 'Русский');
    await waitForText(container, 'Эффект окна');

    expect(commands.editAppSettings).not.toHaveBeenCalled();
    expectNothingLeaked();
  });

  it('should_load_the_pane_by_its_retry_when_it_opens_after_the_root_listeners_failed_to_load', async () => {
    // As in the app: the root listeners observe the settings from the start, the pane later.
    const Listeners = () => {
      useMicaUpdateListener();
      useTransparencyUpdateListener();

      return null;
    };

    const [isOpen, setIsOpen] = createSignal(false);
    const { client, container } = mount(() => (
      <>
        <Listeners />
        <Show when={isOpen()}>
          <AppearancePane />
        </Show>
      </>
    ));

    await settingsCalls.fail(0);
    await vi.waitFor(() =>
      expect(
        client.getQueryState(appSettingsQueries.get().queryKey)?.status,
      ).toBe('error'),
    );

    setIsOpen(true);
    flush();

    // Opening asks again, and that fails too.
    await settingsCalls.fail(1);
    await waitUntil(() =>
      expect(failedEntries(container)).toEqual(BOTH_FAILED),
    );

    retryButton(container).click();
    await settingsCalls.answer(2, SETTINGS);

    await waitUntil(() => expect(failedEntries(container)).toEqual([]));
    expect(transparencySwitch(container)!.checked).toBe(true);
    expect(
      controlOf(container, 'Launcher behavior on game launch')?.textContent,
    ).toContain('Hide');
    expect(settingsCalls.count).toBe(3);
    expectNothingLeaked();
  });
});
