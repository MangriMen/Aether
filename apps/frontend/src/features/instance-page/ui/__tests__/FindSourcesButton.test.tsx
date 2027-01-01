import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ContentFile } from '@/features/content';
import type * as Instance from '@/features/instance';
import type * as Progress from '@/features/progress';
import type * as Dialogs from '@/shared/dialogs';

import { button } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';

const mocks = vi.hoisted(() => ({
  stage: 'installed',
  search: undefined as object | undefined,
  showDialog: vi.fn(),
}));

vi.mock('@/features/instance', async (importOriginal) => ({
  ...(await importOriginal<typeof Instance>()),
  useInstance: () => ({ data: () => ({ installStage: mocks.stage }) }),
}));
vi.mock('@/features/progress', async (importOriginal) => ({
  ...(await importOriginal<typeof Progress>()),
  useSourceSearch: () => () => mocks.search,
}));
vi.mock('@/shared/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof Dialogs>()),
  showDialog: mocks.showDialog,
}));

import { FindSourcesButton } from '../FindSourcesButton';

const { mount } = setupQueryTest();

const file = (contentPath: string, updateProviderId: object | null = null) =>
  ({ contentPath, metadata: null, updateProviderId }) as ContentFile;

const linked = file('mods/linked.jar', { pluginId: 'a', capabilityId: 'b' });

const show = (...files: ContentFile[]) =>
  button(
    mount(() => <FindSourcesButton instanceId='one' files={files} />).container,
    'Find source',
  );

beforeEach(() => {
  mocks.stage = 'installed';
  mocks.search = undefined;
  mocks.showDialog.mockReset();
});

describe('FindSourcesButton', () => {
  it('should_be_there_only_when_a_file_has_no_source', () => {
    expect(show(linked)).toBeUndefined();

    show(linked, file('mods/local.jar'))!.click();

    expect(mocks.showDialog).toHaveBeenCalledExactlyOnceWith(
      expect.any(String),
      expect.any(Function),
      expect.objectContaining({
        instanceId: 'one',
        contentPaths: ['mods/local.jar'],
      }),
    );
  });

  it.each([
    { stage: 'installing', search: undefined, opened: 0 },
    { stage: 'installed', search: {}, opened: 0 },
    { stage: 'not_installed', search: undefined, opened: 1 },
  ])('should_open_$opened_dialogs_when_$stage_and_searching_$search', (is) => {
    const { opened } = is;
    mocks.stage = is.stage;
    mocks.search = is.search;

    const action = show(file('mods/local.jar'))!;
    action.click();

    expect(action.getAttribute('aria-disabled')).toBe(opened ? null : 'true');
    expect(mocks.showDialog).toHaveBeenCalledTimes(opened);
  });
});
