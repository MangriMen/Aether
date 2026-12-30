/* eslint-disable sonarjs/no-hardcoded-ip -- local addresses are what is under test */
import { render } from '@solidjs/web';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { LauncherError } from '@/features/errors';
import type * as UiKit from '@/shared/ui-kit';

import { findErrorAction } from '@/features/errors';
import { useAllowBlockedAddress } from '@/features/plugins';
import { GlobalDialogRenderer, useGlobalDialog } from '@/shared/dialogs';
import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';
import { settle } from '@/test/settle';
import { letMutationsRun, waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  grantHostAccess: vi.fn(),
  grantLocalHostAccess: vi.fn(),
  grantFolderAccess: vi.fn(),
}));

vi.mock('@/platform/ipc', () => ({
  pluginsCommands: commands,
  importersCommands: {},
}));

vi.mock('@/shared/ui-kit', async (importOriginal) => ({
  ...(await importOriginal<typeof UiKit>()),
  showToast: vi.fn(),
}));

import { useEnsurePluginAccess } from '../useEnsurePluginAccess';

type Ensure = ReturnType<typeof useEnsurePluginAccess>;

const disposers: (() => void)[] = [];

const mountInto = (code: () => unknown) => {
  const container = document.createElement('div');
  document.body.append(container);
  disposers.push(render(code as never, container));

  return container;
};

const mountHooks = () => {
  let ensure!: Ensure;
  mountInto(() => (
    <QueryClientProvider client={new QueryClient()}>
      <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
        {(() => {
          ensure = useEnsurePluginAccess();
          useAllowBlockedAddress();
          return <GlobalDialogRenderer />;
        })()}
      </I18nProvider>
    </QueryClientProvider>
  ));

  return ensure;
};

const pressBlockedAddressButton = () => {
  const error = {
    type: 'plugin',
    payload: {
      code: 'ADDRESS_BLOCKED',
      payload: {
        pluginId: 'packwiz',
        host: '192.168.1.10',
        port: 8080,
        cause: { type: 'unknown', details: 'nas refused' },
      },
    },
  } as LauncherError;

  mountInto(findErrorAction(error)!).querySelector('button')!.click();
};

afterEach(() => {
  for (const dispose of disposers.splice(0)) {
    dispose();
  }

  document.body.innerHTML = '';

  for (const command of Object.values(commands)) {
    command.mockReset();
  }

  const [, setStore] = useGlobalDialog();
  setStore((store) => {
    store.dialogs = {};
  });
  settle();
});

// The questions about a command, an update and an install from a file have their own tests.
describe('a question about access for a plugin', () => {
  it.each<[string, keyof typeof commands, string, (ensure: Ensure) => unknown]>(
    [
      [
        'a site',
        'grantHostAccess',
        'example.com',
        (ensure) => ensure('packwiz', 'https://example.com/pack.toml'),
      ],
      [
        'a folder',
        'grantFolderAccess',
        'C:/packs',
        (ensure) => ensure('packwiz', 'C:/packs/pack.toml'),
      ],
      [
        'the local address of a pack',
        'grantLocalHostAccess',
        'localhost:8080',
        (ensure) => ensure('packwiz', 'http://localhost:8080/pack.toml'),
      ],
      [
        'a refused local address',
        'grantLocalHostAccess',
        '192.168.1.10:8080',
        pressBlockedAddressButton,
      ],
    ],
  )(
    'should_give_nothing_when_enter_is_pressed_at_once_on_%s',
    async (_, command, subject, ask) => {
      commands[command].mockResolvedValue({
        type: 'needed',
        host: subject,
        folder: subject,
      });
      const ensure = mountHooks();

      void ask(ensure);

      await waitUntil(() =>
        expect(document.activeElement?.textContent).toBe("Don't allow"),
      );
      // What Enter does on the focused button.
      (document.activeElement as HTMLButtonElement).click();

      await waitUntil(() =>
        expect(document.body.querySelector('[role=dialog]')).toBeNull(),
      );
      // A grant would come only after the answer.
      await letMutationsRun();
      expect(
        commands[command].mock.calls.filter(([, , dryRun]) => !dryRun),
      ).toEqual([]);
    },
  );
});
