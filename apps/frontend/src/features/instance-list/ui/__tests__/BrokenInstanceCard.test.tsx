import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { BrokenInstance } from '@/features/instance';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

const mocks = vi.hoisted(() => ({
  removeBroken: vi.fn(),
  revealInExplorer: vi.fn(),
}));

// The modules themselves: the hook that calls these lives in the feature and skips its index.
vi.mock('@/features/instance/api/instanceQueries', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useRemoveBrokenInstance: () => ({ mutate: mocks.removeBroken }),
}));

vi.mock('@/features/instance/api/revealInExplorer', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useRevealInExplorer: () => ({ mutate: mocks.revealInExplorer }),
}));

import { BrokenInstanceCard } from '../BrokenInstanceCard';

const make = (extra: Partial<BrokenInstance> = {}): BrokenInstance => ({
  id: 'old',
  dir: '/instances/old',
  origin: 'database',
  reason: { code: 'INVALID_GAME_VERSION', payload: { value: '../x' } },
  ...extra,
});

let dispose: (() => void) | undefined;

const mount = (instance: BrokenInstance) => {
  const container = document.createElement('div');
  document.body.append(container);

  dispose = render(
    () => (
      <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
        <BrokenInstanceCard instance={instance} place='card' />
      </I18nProvider>
    ),
    container,
  );

  return container;
};

const buttonByText = (text: string) =>
  [...document.querySelectorAll('button')].find((b) =>
    b.textContent.includes(text),
  );

const card = (container: HTMLElement) =>
  container.querySelector<HTMLButtonElement>('button');

// Dialogs open and portal their content on flush, so every click is followed by one.
const click = (element: HTMLElement | null | undefined) => {
  element?.click();
  flush();
};

const openDetails = (container: HTMLElement) => click(card(container));

const openMenu = (container: HTMLElement) =>
  card(container)?.dispatchEvent(
    new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
  );

beforeEach(() => {
  mocks.removeBroken.mockReset().mockResolvedValue(null);
  mocks.revealInExplorer.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('BrokenInstanceCard', () => {
  it('should_show_the_id_and_that_it_is_damaged_when_the_card_is_drawn', () => {
    const container = mount(make());

    expect(container.textContent).toContain('old');
    expect(container.textContent).toContain('Damaged');
  });

  it('should_be_one_stop_for_the_arrow_keys_when_the_card_is_drawn', () => {
    const container = mount(make());

    const stops = container.querySelectorAll('[data-arrow-nav-item]');

    expect(stops).toHaveLength(1);
    expect(stops[0]).toBe(card(container));
  });

  it('should_show_the_reason_and_the_folder_in_full_when_the_card_is_clicked', () => {
    const container = mount(make());

    openDetails(container);
    click(buttonByText('Details'));

    expect(document.body.textContent).toContain('Unknown game version "../x"');
    expect(document.body.textContent).toContain('/instances/old');
  });

  it('should_say_in_plain_words_what_happened_and_keep_the_technical_cause_in_the_details', () => {
    const container = mount(
      make({
        reason: {
          code: 'UNREADABLE_FILE',
          payload: { cause: { type: 'unknown', details: 'raw cause' } },
        },
      }),
    );

    openDetails(container);

    expect(document.body.textContent).toContain(
      'The settings of this instance are damaged',
    );
    expect(document.body.textContent).not.toContain('raw cause');

    click(buttonByText('Details'));

    expect(document.querySelector('pre')?.textContent).toContain('raw cause');
  });

  it('should_open_its_folder_when_the_button_of_the_details_is_pressed', () => {
    const container = mount(make());
    openDetails(container);

    click(buttonByText('Open folder'));

    expect(mocks.revealInExplorer).toHaveBeenCalledWith({
      path: '/instances/old',
    });
  });

  it('should_offer_no_folder_when_the_id_names_none', () => {
    const container = mount(
      make({ dir: null, reason: { code: 'INVALID_ID' } }),
    );

    openDetails(container);

    expect(buttonByText('Open folder')).toBeUndefined();
    expect(document.body.textContent).toContain('You can delete this record');
  });

  it('should_ask_before_deleting_and_say_the_folder_goes_when_remove_is_chosen_in_the_details', () => {
    const container = mount(make());
    openDetails(container);

    click(buttonByText('Remove'));

    expect(mocks.removeBroken).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain(
      'folder will be deleted from the disk',
    );
  });

  it('should_say_only_the_record_goes_when_the_id_names_no_folder', () => {
    const container = mount(
      make({ dir: null, reason: { code: 'INVALID_ID' } }),
    );
    openDetails(container);

    click(buttonByText('Remove'));

    expect(document.body.textContent).toContain('no files are touched');
  });

  it('should_delete_by_the_id_when_the_deletion_is_confirmed', async () => {
    const container = mount(make());
    openDetails(container);
    click(buttonByText('Remove'));

    const confirm = [...document.querySelectorAll('button')]
      .filter((b) => b.textContent.includes('Remove'))
      .at(-1);
    click(confirm);
    await Promise.resolve();

    expect(mocks.removeBroken).toHaveBeenCalledWith('old');
  });

  it('should_return_the_focus_to_the_card_when_the_confirmation_is_cancelled', async () => {
    const container = mount(make());
    openDetails(container);
    click(buttonByText('Remove'));

    click(buttonByText('Cancel'));

    await vi.waitFor(() =>
      expect(document.activeElement).toBe(card(container)),
    );
  });

  it('should_offer_the_folder_and_the_removal_when_the_menu_is_opened', async () => {
    const container = mount(make());

    openMenu(container);
    await Promise.resolve();

    const items = [...document.querySelectorAll('[role=menuitem]')].map(
      (item) => item.textContent.trim(),
    );
    expect(items).toEqual(['Open folder', 'Remove']);
  });

  it('should_ask_before_deleting_when_remove_is_chosen_in_the_menu', async () => {
    const container = mount(make());
    card(container)?.focus();
    openMenu(container);
    await Promise.resolve();

    [...document.querySelectorAll<HTMLElement>('[role=menuitem]')]
      .find((item) => item.textContent.includes('Remove'))
      ?.dispatchEvent(
        new MouseEvent('pointerup', { bubbles: true, button: 0 }),
      );

    await vi.waitFor(() =>
      expect(document.body.textContent).toContain(
        'folder will be deleted from the disk',
      ),
    );
    expect(mocks.removeBroken).not.toHaveBeenCalled();
    // The menu has given the focus back to the card by now, not after the question.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(document.activeElement?.textContent).toBe('Cancel');
  });
});
