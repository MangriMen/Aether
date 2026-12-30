import { describe, expect, it, vi } from 'vitest';

import type { ContentFile } from '@/features/content';

import { renderWithLanguage } from '@/test/renderWithLanguage';

vi.mock('@/features/instance', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  InstanceIcon: () => <div data-instance-icon />,
}));

import { ContentNameCell } from '../ContentNameCell';

const file = {
  contentPath: 'mods/one.jar',
  fileName: 'one.jar',
  name: null,
  metadata: null,
  disabled: false,
} as unknown as ContentFile;

describe('ContentNameCell', () => {
  it('should_show_the_common_icon_and_not_that_of_an_instance_for_a_mod_without_one', () => {
    const { host } = renderWithLanguage(() => <ContentNameCell file={file} />);

    expect(host.querySelector('svg')).not.toBeNull();
    expect(host.querySelector('img')).toBeNull();
    expect(host.querySelector('[data-instance-icon]')).toBeNull();
  });
});
