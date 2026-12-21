import { flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type { UI_FONTS } from '@/features/appearance';
import type * as Ipc from '@/platform/ipc';

import { deferredCalls, setupQueryTest } from '../../../../test/queryTest';

const commands = vi.hoisted(() => ({
  listSystemFonts: vi.fn<() => Promise<string[]>>(),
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
      { setUiFont: vi.fn(), setCustomFontFamily: vi.fn() },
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

describe('UiFontEntry', () => {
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
