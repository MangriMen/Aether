import { createSignal } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ContentContextType, ContentItem } from '@/features/content';
import type { ContentVersion } from '@/features/content';

import { isBlocked } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const showDialog = vi.hoisted(() => vi.fn());

vi.mock('@/shared/dialogs', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  showDialog,
}));

import { ContentContext } from '@/features/content';

import { ContentVersionActions } from '../ContentVersionActions';

const queryTest = setupQueryTest();

const installContent = vi.fn();

const version = {
  id: 'v1',
  contentId: 'c1',
  webUrl: '',
} as ContentVersion;

const item = (contentType: ContentItem['contentType']) =>
  ({ id: 'c1', contentType }) as ContentItem;

const mount = (options: {
  instanceId?: string;
  item?: ContentItem;
  installed?: string;
}) => {
  const context = [
    { instanceId: options.instanceId },
    {
      installContent,
      isInstalled: () => options.installed !== undefined,
      isInstalling: () => false,
      // As the provider: without an instance nothing is installed anywhere.
      installedVersion: (_: unknown, instanceId: string | undefined) =>
        instanceId ? options.installed : undefined,
    },
  ] as unknown as ContentContextType;

  const { container } = queryTest.mount(() => (
    <ContentContext value={context}>
      <ContentVersionActions version={version} item={options.item} />
    </ContentContext>
  ));

  return container.querySelector('button')!;
};

beforeEach(() => {
  showDialog.mockClear();
  installContent.mockClear();
});

describe('installing a version', () => {
  it('should_ask_for_the_instance_when_the_page_has_none', async () => {
    mount({ item: item('mod') }).click();

    await vi.waitFor(() => expect(showDialog).toHaveBeenCalled());
    expect(showDialog.mock.calls[0]![2]).toMatchObject({
      version: { id: 'v1' },
    });
    expect(installContent).not.toHaveBeenCalled();
  });

  it('should_install_the_asked_version_from_the_dialog_into_the_chosen_instance', async () => {
    mount({ item: item('mod') }).click();
    await vi.waitFor(() => expect(showDialog).toHaveBeenCalled());

    const { manager } = showDialog.mock.calls[0]![2] as {
      manager: {
        installContent: (content: ContentItem, instanceId: string) => void;
      };
    };
    manager.installContent(item('mod'), 'i2');

    expect(installContent).toHaveBeenCalledWith(
      item('mod'),
      'i2',
      'v1',
      undefined,
    );
  });

  it.each([
    ['v1', true],
    ['v0', false],
  ])(
    'should_count_only_the_asked_version_as_installed_when_%s_is_there',
    async (installed, expected) => {
      mount({ item: item('mod'), installed }).click();
      await vi.waitFor(() => expect(showDialog).toHaveBeenCalled());

      const { manager } = showDialog.mock.calls[0]![2] as {
        manager: {
          isInstalled: (contentId: string, instanceId: string) => boolean;
        };
      };

      expect(manager.isInstalled('c1', 'i2')).toBe(expected);
    },
  );

  it.each([
    ['the page has an instance', 'i1', 'mod'],
    ['a modpack makes its own', undefined, 'modpack'],
  ] as const)(
    'should_install_at_once_when_%s',
    (_, instanceId, contentType) => {
      mount({ instanceId, item: item(contentType) }).click();

      expect(installContent).toHaveBeenCalledWith(
        { id: 'c1', contentType },
        undefined,
        'v1',
      );
      expect(showDialog).not.toHaveBeenCalled();
    },
  );

  it('should_offer_nothing_until_the_item_has_arrived', () => {
    expect(mount({}).disabled).toBe(true);
  });

  it('should_follow_the_context_when_the_install_starts_and_ends', async () => {
    const [isInstalling, setIsInstalling] = createSignal(false);
    const [installed, setInstalled] = createSignal<string>();
    const context = [
      { instanceId: 'i1' },
      {
        installContent,
        isInstalling: () => isInstalling(),
        installedVersion: () => installed(),
      },
    ] as unknown as ContentContextType;

    const { container } = queryTest.mount(() => (
      <ContentContext value={context}>
        <ContentVersionActions version={version} item={item('mod')} />
      </ContentContext>
    ));
    const button = () => container.querySelector('button')!;

    expect(button().getAttribute('aria-label')).toBe('Install');
    expect(isBlocked(button())).toBe(false);
    button().focus();

    setIsInstalling(true);
    await waitUntil(() => expect(isBlocked(button())).toBe(true));

    setInstalled('v1');
    setIsInstalling(false);
    await waitUntil(() =>
      expect(button().getAttribute('aria-label')).toBe('Installed'),
    );
    expect(isBlocked(button())).toBe(true);
    expect(document.activeElement).toBe(button());

    button().click();
    expect(installContent).not.toHaveBeenCalled();
  });
});
