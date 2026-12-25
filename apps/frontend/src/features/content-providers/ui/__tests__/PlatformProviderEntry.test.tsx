import { describe, expect, it, vi } from 'vitest';

import type { ProviderIdDto } from '@/platform/bindings/settings';

import { setupQueryTest } from '@/test/queryTest';
import { chooseOption } from '@/test/select';
import { waitUntil } from '@/test/waitUntil';

import { PlatformProviderEntry } from '../PlatformProviderEntry';

const queryTest = setupQueryTest();

const catalog = { pluginId: 'plugin', capabilityId: 'catalog' };
const providers = [{ providerId: catalog, name: 'Catalog (plugin)' }];

const mount = (selected?: ProviderIdDto | null) => {
  const onChoose =
    vi.fn<(platform: string, providerId: ProviderIdDto | null) => void>();
  const { container } = queryTest.mount(() => (
    <PlatformProviderEntry
      platform='modrinth'
      providers={providers}
      selected={selected}
      onChoose={onChoose}
    />
  ));
  const trigger = () =>
    container.querySelector<HTMLButtonElement>(
      'button[aria-haspopup="listbox"]',
    )!;

  return { trigger, onChoose };
};

describe('PlatformProviderEntry', () => {
  it('should_show_automatic_when_nothing_is_chosen', async () => {
    const { trigger, onChoose } = mount();

    await waitUntil(() => expect(trigger().textContent).toBe('Automatic'));

    await chooseOption(trigger(), 'Catalog (plugin)');

    expect(onChoose.mock.calls).toEqual([['modrinth', catalog]]);
  });

  it('should_choose_no_provider_when_automatic_is_picked', async () => {
    const { trigger, onChoose } = mount({ ...catalog });

    await chooseOption(trigger(), 'Automatic');

    expect(onChoose.mock.calls).toEqual([['modrinth', null]]);
  });

  it('should_show_a_stored_provider_that_is_gone', async () => {
    const { trigger, onChoose } = mount({
      pluginId: 'gone',
      capabilityId: 'catalog',
    });

    await waitUntil(() =>
      expect(trigger().textContent).toContain('gone#catalog'),
    );
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('should_let_an_unreadable_choice_be_reset', async () => {
    const { trigger, onChoose } = mount(null);

    await waitUntil(() =>
      expect(trigger().textContent).toBe('Unknown provider (unavailable)'),
    );

    await chooseOption(trigger(), 'Automatic');

    expect(onChoose.mock.calls).toEqual([['modrinth', null]]);
  });
});
