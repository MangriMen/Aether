import { render } from '@solidjs/web';
import { afterEach, describe, expect, it } from 'vitest';

import type { ModdedLoaderVersion } from '@/features/minecraft';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';
import { fakeLayout, restoreLayout } from '@/test/fakeLayout';
import { chooseOption } from '@/test/select';
import { waitUntil } from '@/test/waitUntil';

import { SelectSpecificLoaderVersion } from '../SelectSpecificLoaderVersion';
import { VirtualizedVersionSelect } from '../VirtualizedVersionSelect';

let dispose: (() => void) | undefined;

const options = [
  { id: '0.15.0', stable: true },
  { id: '0.16.0', stable: false },
] as unknown as ModdedLoaderVersion[];

const mount = (
  value: ModdedLoaderVersion | null,
  props: { open?: boolean } = {},
) => {
  const container = document.createElement('div');
  document.body.append(container);
  dispose = render(
    () => (
      <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
        <SelectSpecificLoaderVersion
          options={options}
          value={value}
          placeholder='Pick a version'
          {...props}
        />
      </I18nProvider>
    ),
    container,
  );
  return container;
};

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  restoreLayout();
});

describe('SelectSpecificLoaderVersion', () => {
  it('should show the controlled value', () => {
    expect(mount(options[1] ?? null).textContent).toContain('0.16.0');
  });

  it('should show the placeholder when the form value is empty', () => {
    const container = mount(null);

    expect(container.textContent).toContain('Pick a version');
    expect(container.textContent).not.toContain('0.15.0');
  });

  // The game version select looks its value up in the options and gives `undefined`.
  it('should not show a pick the owner ignores when the value is undefined', async () => {
    fakeLayout();
    const container = document.createElement('div');
    document.body.append(container);
    dispose = render(
      () => (
        <VirtualizedVersionSelect
          options={options}
          value={undefined}
          placeholder='Pick a version'
        />
      ),
      container,
    );

    await chooseOption(container.querySelector('button')!, '0.15.0');

    expect(container.textContent).toContain('Pick a version');
  });

  it('should mark only the stable version in the list', async () => {
    fakeLayout();
    mount(null, { open: true });

    await waitUntil(() =>
      expect(
        [...document.querySelectorAll('[role="option"]')].map(
          (option) => option.textContent,
        ),
      ).toEqual(['0.15.0Stable', '0.16.0']),
    );
  });
});
