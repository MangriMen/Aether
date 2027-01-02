import { describe, expect, it, vi } from 'vitest';

import type { Plugin } from '@/features/plugins';

import { deferred } from '@/test/deferred';
import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  enable: vi.fn(),
  disable: vi.fn(),
  remove: vi.fn(),
  checkForUpdates: vi.fn(),
  previewPluginUpdate: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  pluginsCommands: commands,
}));

const askConfirmation = vi.hoisted(() => vi.fn());

vi.mock('@/shared/dialogs', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  askConfirmation,
}));

import { PluginDetailsActions } from '../PluginDetailsActions';

const calls = {
  enable: deferredCalls<void>(commands.enable),
  disable: deferredCalls<void>(commands.disable),
};
const queryTest = setupQueryTest();

const plugin = (id: string, state: Plugin['state']) =>
  ({ manifest: { metadata: { id, name: id } }, state }) as unknown as Plugin;

const button = (container: Element, text: string) =>
  [...container.querySelectorAll('button')].find((element) =>
    element.textContent.includes(text),
  )!;

describe('PluginDetailsActions', () => {
  it('should_remove_the_plugin_only_after_the_confirmation', async () => {
    commands.remove.mockReturnValue(new Promise(() => {}));
    const { promise, resolve } = deferred<boolean>();
    askConfirmation.mockReturnValueOnce(Promise.resolve(false));
    askConfirmation.mockReturnValueOnce(promise);
    const { container } = queryTest.mount(() => (
      <PluginDetailsActions plugin={plugin('a', 'loaded')} />
    ));

    button(container, 'Remove').click();
    button(container, 'Remove').click();
    expect(commands.remove).not.toHaveBeenCalled();

    resolve(true);

    await waitUntil(() => expect(commands.remove).toHaveBeenCalledOnce());
  });

  it('should_block_the_toggle_from_elsewhere_while_the_plugin_is_being_removed', async () => {
    commands.remove.mockReturnValue(new Promise(() => {}));
    askConfirmation.mockResolvedValueOnce(true);
    const { container } = queryTest.mount(() => (
      <>
        <section>
          <PluginDetailsActions plugin={plugin('a', 'loaded')} />
        </section>
        <section>
          <PluginDetailsActions plugin={plugin('a', 'loaded')} />
        </section>
      </>
    ));
    const [first, second] = container.querySelectorAll('section');

    button(first!, 'Remove').click();

    // Held off without `disabled`, so that it keeps the focus.
    await waitUntil(() =>
      expect(button(second!, 'Disable').getAttribute('aria-disabled')).toBe(
        'true',
      ),
    );
    expect(button(second!, 'Remove').disabled).toBe(true);
  });

  it('should_give_the_focus_back_to_the_version_list_when_its_update_question_is_cancelled', async () => {
    commands.checkForUpdates.mockResolvedValue({
      hasUpdate: false,
      currentTag: 'v2',
      allReleases: [{ tagName: 'v2' }, { tagName: 'v1' }],
    });
    commands.previewPluginUpdate.mockReturnValue(new Promise(() => {}));
    const { container } = queryTest.mount(() => (
      <PluginDetailsActions plugin={plugin('a', 'loaded')} />
    ));

    button(container, 'Check for updates').click();
    const versions = () =>
      container.querySelector<HTMLElement>('[aria-label="Switch to version"]')!;
    await waitUntil(() => expect(versions()).not.toBeNull());

    // Not in jsdom, and the menu scrolls its items into view.
    Element.prototype.scrollIntoView = () => {};
    versions().focus();
    versions().dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    );
    const item = () =>
      [...document.querySelectorAll<HTMLElement>('[role=menuitem]')].find(
        (element) => element.textContent.trim() === 'v1',
      )!;
    await waitUntil(() => expect(item()).toBeDefined());

    item().focus();
    item().dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    );
    const dialog = () => document.querySelector<HTMLElement>('[role=dialog]')!;
    await waitUntil(() =>
      expect(dialog()?.contains(document.activeElement)).toBe(true),
    );

    button(dialog(), 'Cancel').click();

    await waitUntil(() => expect(document.activeElement).toBe(versions()));
  });

  it.each([
    { label: 'Disable', state: 'loaded', command: 'disable' },
    { label: 'Enable', state: 'not_loaded', command: 'enable' },
  ] as const)(
    'should_block_the_removal_of_that_plugin_only_when_a_toggle_is_under_way: $command',
    async ({ label, state, command }) => {
      const { container } = queryTest.mount(() => (
        <>
          <section>
            <PluginDetailsActions plugin={plugin('a', state)} />
          </section>
          <section>
            <PluginDetailsActions plugin={plugin('b', state)} />
          </section>
        </>
      ));
      const [first, second] = container.querySelectorAll('section');

      expect(button(first!, 'Remove').disabled).toBe(false);

      button(first!, label).click();
      await waitUntil(() =>
        expect(button(first!, 'Remove').disabled).toBe(true),
      );
      expect(button(second!, 'Remove').disabled).toBe(false);

      await calls[command].answer(0, undefined);
      await waitUntil(() =>
        expect(button(first!, 'Remove').disabled).toBe(false),
      );
    },
  );
});
