import { describe, expect, it, vi } from 'vitest';

import type { Instance } from '@/features/instance';

import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

// It has a test of its own, and needs the running instances.
vi.mock('../RemoveInstanceGroup', () => ({ RemoveInstanceGroup: () => null }));

import { GeneralTab } from '../GeneralTab';

const queryTest = setupQueryTest();

describe('GeneralTab', () => {
  it('should_show_the_saved_name_again_when_the_rename_fails', async () => {
    const failure = new Error('core refused');
    const editInstance = vi.fn(() => Promise.reject(failure));
    const instance = { id: 'i1', name: 'Survival', iconPath: null };

    const { container } = queryTest.mount(() => (
      <GeneralTab instance={instance as Instance} editInstance={editInstance} />
    ));
    const name = container.querySelector<HTMLInputElement>('input')!;

    await waitUntil(() => expect(name.value).toBe('Survival'));

    name.value = 'Creative';
    name.dispatchEvent(new InputEvent('input', { bubbles: true }));
    name.dispatchEvent(new FocusEvent('blur'));

    await vi.waitFor(() =>
      expect(editInstance).toHaveBeenCalledWith({
        id: 'i1',
        edit: expect.objectContaining({ name: 'Creative' }),
      }),
    );
    await waitUntil(() => expect(name.value).toBe('Survival'));
  });
});
