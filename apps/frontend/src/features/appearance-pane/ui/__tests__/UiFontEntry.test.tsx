import { flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { UI_FONTS } from '@/features/appearance';
import type * as Ipc from '@/platform/ipc';

import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  listSystemFonts: vi.fn<() => Promise<string[]>>(),
}));

const theme = vi.hoisted(() => ({
  setUiFont: vi.fn(),
  setCustomFontFamily: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    settingsCommands: { ...original.settingsCommands, ...commands },
  };
});

vi.mock('@/features/appearance', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  const fonts = original.UI_FONTS as typeof UI_FONTS;

  return {
    ...original,
    useThemeContext: () => [
      { uiFont: fonts.System, customFontFamily: '' },
      theme,
    ],
  };
});

import { settingsQueries } from '@/features/settings';

import { UiFontEntry } from '../UiFontEntry';

const calls = deferredCalls(commands.listSystemFonts);
const queryTest = setupQueryTest();
const { state } = queryTest;

const mount = () => queryTest.mount(() => <UiFontEntry />);

const input = (container: HTMLElement) => container.querySelector('input')!;

const optionLabels = () =>
  [...document.querySelectorAll('[role="option"]')].map((option) =>
    option.textContent?.trim(),
  );

const openList = (container: HTMLElement) => {
  input(container).focus();
  flush();
};

const type = (container: HTMLElement, value: string) => {
  const field = input(container);

  field.value = value;
  field.dispatchEvent(new InputEvent('input', { bubbles: true }));
  flush();
};

const press = async (container: HTMLElement, key: string) => {
  input(container).dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true }),
  );
  await Promise.resolve();
  flush();
};

const openWithFonts = async (fonts: string[]) => {
  const { container } = mount();

  await calls.answer(0, fonts);
  openList(container);
  await waitUntil(() => expect(optionLabels()).toContain(fonts[0]));

  return container;
};

describe('UiFontEntry', () => {
  beforeEach(() => {
    theme.setUiFont.mockClear();
    theme.setCustomFontFamily.mockClear();
  });

  it('should_apply_the_typed_name_on_enter_rather_than_the_highlighted_option', async () => {
    const container = await openWithFonts(['Fira Code']);

    type(container, 'Fira');
    await press(container, 'Enter');
    input(container).blur();
    flush();

    expect(theme.setCustomFontFamily).toHaveBeenLastCalledWith('Fira');
    expect(theme.setUiFont).toHaveBeenLastCalledWith('custom');
    expect(optionLabels()).toEqual([]);
  });

  it('should_apply_the_option_picked_with_the_arrows_on_enter', async () => {
    const container = await openWithFonts(['Fira Code']);

    type(container, 'Fira');
    await press(container, 'ArrowDown');
    await press(container, 'Enter');
    input(container).blur();
    flush();

    expect(theme.setCustomFontFamily).toHaveBeenLastCalledWith('Fira Code');
    expect(theme.setCustomFontFamily).not.toHaveBeenCalledWith('Fira');
    expect(optionLabels()).toEqual([]);
  });

  it('should_drop_the_typed_name_when_the_applied_option_is_picked_with_the_arrows', async () => {
    const container = await openWithFonts(['System Mono']);

    type(container, 'Syst');
    await press(container, 'ArrowDown');
    await press(container, 'ArrowUp');
    await press(container, 'Enter');
    input(container).blur();
    flush();

    expect(theme.setCustomFontFamily).not.toHaveBeenCalled();
    expect(optionLabels()).toEqual([]);
  });

  it('should_apply_the_typed_name_on_enter_when_the_arrows_have_no_option_to_pick', async () => {
    const container = await openWithFonts(['Fira Code']);

    type(container, 'Nothing Like It');
    await press(container, 'ArrowDown');
    // As seen in the app: once the list has closed, the field may still point at the row it
    // had. jsdom does not close the list that way, so the attribute is set by hand.
    input(container).setAttribute('aria-activedescendant', 'gone-row');
    await press(container, 'Enter');

    expect(theme.setCustomFontFamily).toHaveBeenLastCalledWith(
      'Nothing Like It',
    );
  });

  it('should_drop_the_typed_name_when_the_applied_option_is_clicked', async () => {
    const container = await openWithFonts(['System Mono']);

    type(container, 'Syst');
    const applied = [...document.querySelectorAll('[role="option"]')].find(
      (option) => option.textContent?.trim() === 'System',
    )!;
    const init = { bubbles: true, button: 0, pointerType: 'mouse' };
    applied.dispatchEvent(new PointerEvent('pointerdown', init));
    applied.dispatchEvent(new PointerEvent('pointerup', init));
    applied.dispatchEvent(new MouseEvent('click', init));
    await Promise.resolve();
    flush();
    input(container).blur();
    flush();

    expect(optionLabels()).toEqual([]);
    expect(theme.setCustomFontFamily).not.toHaveBeenCalled();
  });

  it('should_offer_the_built_in_choices_when_the_installed_fonts_are_not_listed_yet', async () => {
    const { container } = mount();

    await vi.waitFor(() => expect(calls.count).toBe(1));
    openList(container);

    expect(input(container).value).toBe('System');
    expect(optionLabels()).toEqual(['System', 'Inter']);
    expect(state.outerFallbackShown).toBe(false);
  });

  it('should_keep_the_built_in_choices_when_the_installed_fonts_cannot_be_listed', async () => {
    const { container } = mount();

    await calls.fail(0);
    openList(container);

    expect(optionLabels()).toEqual(['System', 'Inter']);
    expect(state.outerErrorShown).toBe(false);
    expect(state.outerFallbackShown).toBe(false);
  });

  it('should_offer_the_installed_fonts_when_they_are_listed', async () => {
    const { client, container } = mount();

    await calls.answer(0, ['Fira Code', 'Inter']);
    await vi.waitFor(() =>
      expect(
        client.getQueryState(settingsQueries.systemFonts().queryKey)
          ?.dataUpdatedAt,
      ).toBeGreaterThan(0),
    );
    openList(container);

    await vi.waitFor(() => {
      flush();
      expect(optionLabels()).toEqual(['System', 'Inter', 'Fira Code']);
    });
    expect(state.diagnostics).toEqual([]);
  });
});
