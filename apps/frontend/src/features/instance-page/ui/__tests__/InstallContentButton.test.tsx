import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn() }));
vi.mock('@/features/content', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useImportContents: () => ({ mutate: vi.fn() }),
}));

import { InstallContentButton } from '../InstallContentButton';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('InstallContentButton', () => {
  it('keeps its own props off the root element', () => {
    dispose = render(
      () => (
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <InstallContentButton
            data-testid='root'
            instanceId='inst'
            contentTypes={['mod']}
            disabled
          />
        </I18nProvider>
      ),
      document.body,
    );

    const root = document.querySelector('[data-testid="root"]')!;

    expect(root.getAttributeNames().sort()).toEqual(['class', 'data-testid']);
  });
});
