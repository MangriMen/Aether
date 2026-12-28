import { afterEach, describe, expect, it, vi } from 'vitest';

import { setupQueryTest } from '@/test/queryTest';
import { letMutationsRun } from '@/test/waitUntil';

import type { ContentContextType } from '../../model/contentContext';
import type { ContentItem } from '../../model/contentItem';

const openDialog = vi.hoisted(() => vi.fn());

vi.mock('../useInstallContentDialog', () => ({
  useInstallContentDialog: () => ({
    open: openDialog,
    isPrefetching: () => false,
  }),
}));

import { ContentContext } from '../../model/contentContext';
import { ContentType } from '../../model/contentType';
import { ContentInstallButton } from '../../ui/ContentInstallButton';
import { useContentItemActions } from '../useContentItemActions';

const queryTest = setupQueryTest();

afterEach(() => {
  openDialog.mockReset();
});

const Item = (props: { item: ContentItem }) => {
  const { isInstalled, isInstalling, requestInstall } = useContentItemActions(
    () => props.item,
  );

  return (
    <ContentInstallButton
      isInstalled={isInstalled()}
      isInstalling={isInstalling()}
      onClick={() => void requestInstall()}
    />
  );
};

const press = async (contentType: ContentType, instanceId?: string) => {
  const item = { id: 'c1', contentType } as ContentItem;
  const installContent = vi.fn();
  const context: ContentContextType = [
    { instanceId },
    {
      installContent,
      isInstalled: () => false,
      isInstalling: () => false,
      installedVersion: () => undefined,
    },
  ];

  const { container } = queryTest.mount(() => (
    <ContentContext value={context}>
      <Item item={item} />
    </ContentContext>
  ));
  container.querySelector('button')!.click();
  await letMutationsRun();

  return { item, installContent };
};

describe('useContentItemActions', () => {
  it.each([
    ['content on the page of an instance', ContentType.Mod, 'a'],
    ['a modpack', ContentType.Modpack, undefined],
  ])(
    'should_install_%s_without_asking_where',
    async (_, contentType, instanceId) => {
      const { item, installContent } = await press(contentType, instanceId);

      expect(installContent).toHaveBeenCalledWith(item);
      expect(openDialog).not.toHaveBeenCalled();
    },
  );

  it('should_ask_which_instance_where_the_page_has_none', async () => {
    const { item, installContent } = await press(ContentType.Mod);

    expect(openDialog).toHaveBeenCalledWith(item);
    expect(installContent).not.toHaveBeenCalled();
  });
});
