import { createStore, flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { UI_FONTS, UiFont } from '@/features/appearance';
import type * as Ipc from '@/platform/ipc';

import { fakeLayout, restoreLayout } from '@/test/fakeLayout';
import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  listSystemFonts: vi.fn<() => Promise<string[]>>(),
}));

const theme = vi.hoisted(() => ({
  // Made anew by each test.
  state: undefined as { uiFont: string; customFontFamily: string } | undefined,
  setUiFont: vi.fn<(value: UiFont) => void>(),
  setCustomFontFamily: vi.fn<(value: string) => void>(),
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

  return {
    ...original,
    useThemeContext: () => [theme.state, theme],
  };
});

import { settingsQueries } from '@/features/settings';

import { UiFontEntry } from '../UiFontEntry';

const calls = deferredCalls(commands.listSystemFonts);
const queryTest = setupQueryTest();
const { state } = queryTest;

const SYSTEM_FONT: (typeof UI_FONTS)['System'] = 'system';

const mount = () => queryTest.mount(() => <UiFontEntry />);

const input = (container: HTMLElement) => container.querySelector('input')!;

const options = () => [
  ...document.querySelectorAll<HTMLElement>('[role="option"]'),
];

const optionLabels = () =>
  options().map((option) => option.textContent?.trim());

const option = (label: string) =>
  options().find((element) => element.textContent?.trim() === label)!;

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

const settle = async () => {
  await Promise.resolve();
  flush();
};

const press = async (
  container: HTMLElement,
  key: string,
  init?: KeyboardEventInit,
) => {
  input(container).dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, ...init }),
  );
  await settle();
};

const leave = async (container: HTMLElement) => {
  input(container).blur();
  await settle();
};

const click = async (element: Element) => {
  const init = { bubbles: true, button: 0, pointerType: 'mouse' };

  element.dispatchEvent(new PointerEvent('pointerdown', init));
  element.dispatchEvent(new PointerEvent('pointerup', init));
  element.dispatchEvent(new MouseEvent('click', init));
  await settle();
};

const pressChevron = async (container: HTMLElement) => {
  container.querySelector('button')!.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      button: 0,
      pointerType: 'mouse',
    }),
  );
  await settle();
};

const openWithFonts = async (fonts: string[]) => {
  const { container } = mount();

  await calls.answer(0, fonts);
  openList(container);
  await waitUntil(() => expect(optionLabels()).toContain(fonts[0]));

  return container;
};

const expectNothingApplied = () => {
  expect(theme.setUiFont).not.toHaveBeenCalled();
  expect(theme.setCustomFontFamily).not.toHaveBeenCalled();
};

// Picking the applied option writes it again, which changes nothing.
const expectSystemFontKept = () => {
  expect(theme.setCustomFontFamily).not.toHaveBeenCalled();
  expect(theme.state!.uiFont).toBe(SYSTEM_FONT);
};

describe('UiFontEntry', () => {
  beforeEach(() => {
    const [store, setStore] = createStore({
      uiFont: SYSTEM_FONT as string,
      customFontFamily: '',
    });

    theme.state = store;
    theme.setUiFont.mockReset().mockImplementation((value) => {
      setStore((draft) => {
        draft.uiFont = value;
      });
    });
    theme.setCustomFontFamily.mockReset().mockImplementation((value) => {
      setStore((draft) => {
        draft.customFontFamily = value;
      });
    });
  });

  afterEach(() => {
    restoreLayout();
  });

  it('should_apply_the_typed_name_on_enter', async () => {
    const container = await openWithFonts(['Fira Code']);

    type(container, 'Fira');
    await press(container, 'Enter');
    await leave(container);

    expect(theme.setCustomFontFamily.mock.calls).toEqual([['Fira']]);
    expect(input(container).value).toBe('Fira');
    expect(optionLabels()).toEqual([]);
  });

  it('should_apply_the_typed_name_over_the_option_under_the_mouse', async () => {
    const container = await openWithFonts(['Fira Code']);

    type(container, 'Fira');
    option('Fira Code').dispatchEvent(
      new PointerEvent('pointermove', {
        bubbles: true,
        pointerType: 'mouse',
      }),
    );
    flush();
    await press(container, 'Enter');

    expect(theme.setCustomFontFamily.mock.calls).toEqual([['Fira']]);
  });

  it('should_apply_the_option_picked_with_the_arrows_on_enter', async () => {
    const container = await openWithFonts(['Fira Code']);

    type(container, 'Fira');
    await press(container, 'ArrowDown');
    await press(container, 'Enter');
    await leave(container);

    expect(theme.setCustomFontFamily.mock.calls).toEqual([['Fira Code']]);
    expect(input(container).value).toBe('Fira Code');
    expect(optionLabels()).toEqual([]);
  });

  it('should_apply_the_row_of_a_long_list_reached_by_end', async () => {
    fakeLayout();
    const fonts = Array.from(
      { length: 60 },
      (_, index) => `Font ${String(index).padStart(2, '0')}`,
    );
    const container = await openWithFonts(fonts);

    type(container, 'Font');
    await press(container, 'End');
    await press(container, 'Enter');

    expect(theme.setCustomFontFamily.mock.calls).toEqual([['Font 59']]);
  });

  it('should_show_the_applied_name_when_the_applied_option_is_picked_with_the_arrows', async () => {
    const container = await openWithFonts(['System Mono']);

    type(container, 'Syst');
    await press(container, 'ArrowDown');
    await press(container, 'ArrowUp');
    await press(container, 'Enter');

    expect(input(container).value).toBe('System');
    expect(optionLabels()).toEqual([]);
    await leave(container);
    expectSystemFontKept();
  });

  it('should_show_the_applied_name_when_the_applied_option_is_clicked', async () => {
    const container = await openWithFonts(['System Mono']);

    type(container, 'Syst');
    await click(option('System'));

    expect(input(container).value).toBe('System');
    expect(optionLabels()).toEqual([]);
    await leave(container);
    expectSystemFontKept();
  });

  it('should_apply_the_clicked_option_rather_than_the_typed_name', async () => {
    const container = await openWithFonts(['Fira Code']);

    type(container, 'Fira');
    await click(option('Fira Code'));
    await leave(container);

    expect(theme.setCustomFontFamily.mock.calls).toEqual([['Fira Code']]);
  });

  it('should_apply_the_typed_name_on_enter_after_the_list_was_closed', async () => {
    const container = await openWithFonts(['Fira Code']);

    type(container, 'Fira');
    await pressChevron(container);
    expect(optionLabels()).toEqual([]);
    await press(container, 'Enter');

    expect(theme.setCustomFontFamily.mock.calls).toEqual([['Fira']]);
  });

  it('should_forget_the_arrows_once_the_list_was_closed', async () => {
    const container = await openWithFonts(['Fira Code']);

    type(container, 'Fira');
    await press(container, 'ArrowDown');
    await pressChevron(container);
    await pressChevron(container);
    // A row highlighted by other means, as the applied one is on opening in a browser.
    option('System').dispatchEvent(
      new PointerEvent('pointermove', {
        bubbles: true,
        pointerType: 'mouse',
      }),
    );
    flush();
    await press(container, 'Enter');

    expect(theme.setCustomFontFamily.mock.calls).toEqual([['Fira']]);
  });

  it('should_not_apply_the_typed_name_when_the_focus_goes_to_the_chevron', async () => {
    const container = await openWithFonts(['Fira Code']);

    type(container, 'Fira');
    // A touch does not keep the focus in the field the way a mouse press does.
    container.querySelector('button')!.focus();
    await settle();

    expect(input(container).value).toBe('Fira');
    expectNothingApplied();
  });

  it('should_apply_the_typed_name_on_enter_when_the_arrows_have_no_option_to_pick', async () => {
    const container = await openWithFonts(['Fira Code']);

    type(container, 'Nothing Like It');
    await press(container, 'ArrowDown');
    await press(container, 'Enter');

    expect(theme.setCustomFontFamily.mock.calls).toEqual([['Nothing Like It']]);
  });

  it('should_apply_what_is_typed_into_the_closed_list', async () => {
    const container = await openWithFonts(['System Mono']);

    await press(container, 'Escape');
    type(container, 'Syst');
    await press(container, 'Enter');

    expect(theme.setCustomFontFamily.mock.calls).toEqual([['Syst']]);
  });

  it('should_show_the_listed_name_typed_in_another_case', async () => {
    const container = await openWithFonts(['Fira Code']);

    type(container, 'fira code');
    await press(container, 'Enter');

    expect(input(container).value).toBe('Fira Code');
  });

  it.each(['system', '', "';"])(
    'should_show_the_applied_name_again_after_typing_%j',
    async (text) => {
      const container = await openWithFonts(['Fira Code']);

      type(container, text);
      await leave(container);

      expect(input(container).value).toBe('System');
    },
  );

  it('should_keep_showing_the_applied_name_after_a_second_escape', async () => {
    const container = await openWithFonts(['Fira Code']);

    type(container, 'Nothing');
    await press(container, 'Escape');
    await press(container, 'Escape');
    await leave(container);

    expect(input(container).value).toBe('System');
    expectNothingApplied();
  });

  it('should_drop_the_typed_name_on_alt_arrow_up', async () => {
    const container = await openWithFonts(['Fira Code']);

    type(container, 'Fira');
    await press(container, 'ArrowUp', { altKey: true });
    await leave(container);

    expect(input(container).value).toBe('System');
    expectNothingApplied();
  });

  it('should_leave_the_keys_of_a_composition_to_the_input_method', async () => {
    const container = await openWithFonts(['Fira Code']);

    type(container, 'Fira');
    await press(container, 'ArrowDown', { isComposing: true });
    await press(container, 'Enter', { isComposing: true });

    expectNothingApplied();
    expect(input(container).value).toBe('Fira');

    await press(container, 'Enter');

    expect(theme.setCustomFontFamily.mock.calls).toEqual([['Fira']]);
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
