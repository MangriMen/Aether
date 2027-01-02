import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Content from '@/features/content';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';
import { waitUntil } from '@/test/waitUntil';

const picker = vi.hoisted(() => ({
  open: vi.fn<() => Promise<string[] | null>>(),
}));
const importContents = vi.hoisted(() => vi.fn());

vi.mock('@tauri-apps/plugin-dialog', () => ({ open: picker.open }));
vi.mock('@/features/content', async (importOriginal) => ({
  ...(await importOriginal<typeof Content>()),
  useImportContents: () => ({ mutate: importContents }),
}));

import { InstallContentButton } from '../InstallContentButton';

let dispose: (() => void) | undefined;

beforeEach(() => {
  picker.open.mockReset();
  importContents.mockReset();
  // jsdom has no scrolling, which the trigger of the menu calls.
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

const press = (element: HTMLElement) => {
  element.focus();
  element.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    }),
  );
  flush();
};

/** Opens the menu of the button and picks "Add datapack". */
const chooseDataPack = async () => {
  dispose = render(
    () => (
      <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
        <InstallContentButton
          instanceId='inst'
          contentTypes={['mod', 'datapack']}
        />
      </I18nProvider>
    ),
    document.body,
  );
  press(document.querySelector<HTMLElement>('button[aria-label="Add"]')!);

  const items = () => [
    ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
  ];
  await waitUntil(() => expect(items()).toHaveLength(2));
  press(items()[1]!);
  await waitUntil(() => expect(picker.open).toHaveBeenCalledTimes(1));
};

describe('InstallContentButton', () => {
  it('should_import_the_picked_files_as_the_chosen_content_type', async () => {
    picker.open.mockResolvedValue(['/a.zip', '/b.zip']);

    await chooseDataPack();

    await waitUntil(() =>
      expect(importContents).toHaveBeenCalledExactlyOnceWith({
        id: 'inst',
        paths: ['/a.zip', '/b.zip'],
        type: 'datapack',
      }),
    );
    expect(picker.open).toHaveBeenCalledWith({
      multiple: true,
      directory: false,
      filters: expect.arrayContaining([
        { name: 'Data Packs', extensions: ['zip'] },
      ]),
    });
  });

  it('should_import_nothing_when_the_file_picker_is_dismissed', async () => {
    picker.open.mockResolvedValue(null);

    await chooseDataPack();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(importContents).not.toHaveBeenCalled();
  });
});
