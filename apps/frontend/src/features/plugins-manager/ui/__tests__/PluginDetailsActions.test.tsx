import { describe, expect, it, vi } from 'vitest';

import type { Plugin } from '@/features/plugins';

import { deferred } from '@/test/deferred';
import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  enable: vi.fn(),
  disable: vi.fn(),
  remove: vi.fn(),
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

    await waitUntil(() =>
      expect(button(second!, 'Disable').disabled).toBe(true),
    );
    expect(button(second!, 'Remove').disabled).toBe(true);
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
