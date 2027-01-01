import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { PluginPermissionsPreviewDto } from '@/platform/bindings/plugin';

import { deferred } from '@/test/deferred';
import { button } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';

const commands = vi.hoisted(() => ({
  previewPluginPermissions: vi.fn(),
  confirmPluginPermissions: vi.fn(),
  declineNewPluginAccess: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  pluginsCommands: commands,
}));

import { PluginPermissionsDialog } from '../PluginPermissionsDialog';

const preview = (
  overrides: Partial<PluginPermissionsPreviewDto> = {},
): PluginPermissionsPreviewDto => ({
  manifest: {
    id: 'packwiz',
    name: 'Packwiz',
    version: '1.0.0',
    description: null,
    authors: [],
    license: null,
    apiVersion: null,
    allowedHosts: ['api.example.com'],
    wideAllowedHosts: [],
    hostFunctions: ['run_command'],
    hostFunctionRisks: ['runs_programs'],
  },
  capabilities: null,
  settings: null,
  wideSettingsHosts: [],
  newAccess: null,
  canDeclineNewAccess: false,
  diff: null,
  token: 'first',
  ...overrides,
});

const settings = {
  allowedHosts: ['*'],
  localHosts: ['localhost:8080'],
  allowedPaths: [{ hostPath: 'C:/data', pluginPath: '/data', readOnly: false }],
  ignoredPaths: [],
  commandApprovals: [
    {
      jar: '/cache/tool.jar',
      currentDir: 'C:/pack',
      approvedAt: '2026-01-01T00:00:00Z',
      commandSha256: 'command',
      jarSha256: 'sha',
      jvmOptions: [],
    },
  ],
};

const allow = () => button(document, 'Allow and enable')!;
const refuse = () => button(document, 'Do not enable')!;
const decline = () => button(document, 'Enable without new access');
const access = () =>
  document.querySelector('[data-testid=plugin-settings-access]')?.textContent;
const text = () => document.querySelector('[role=dialog]')?.textContent ?? '';

const queryTest = setupQueryTest();

/** The question as it has just shown, with no way to say yes yet. */
const show = async () => {
  const onConfirmed = vi.fn();
  const onOpenChange = vi.fn();
  queryTest.mount(() => (
    <PluginPermissionsDialog
      open
      pluginId='packwiz'
      pluginLabel='Packwiz (packwiz)'
      onConfirmed={onConfirmed}
      onOpenChange={onOpenChange}
    />
  ));
  await vi.waitFor(() => expect(text()).toContain('run_command'));

  return { onConfirmed, onOpenChange };
};

const mount = async () => {
  const handlers = await show();
  // Not under a click meant for what was there before.
  allow().click();
  expect(allow().disabled).toBe(true);
  expect(commands.confirmPluginPermissions).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(allow().disabled).toBe(false));

  return handlers;
};

describe('PluginPermissionsDialog', () => {
  beforeEach(() => {
    commands.previewPluginPermissions.mockReset().mockResolvedValue(preview());
    commands.confirmPluginPermissions.mockReset().mockResolvedValue(null);
    commands.declineNewPluginAccess.mockReset().mockResolvedValue(null);
  });

  it('should_show_what_the_plugin_asks_for_with_the_focus_on_the_refusal', async () => {
    await mount();

    expect(text()).toContain('Enable Packwiz (packwiz)?');
    expect(text()).toContain('run_command');
    expect(text()).toContain('api.example.com');
    await vi.waitFor(() => expect(document.activeElement).toBe(refuse()));
  });

  it('should_show_the_access_that_came_with_the_settings', async () => {
    commands.previewPluginPermissions.mockResolvedValue(
      preview({ settings, wideSettingsHosts: ['*'] }),
    );
    await mount();

    for (const entry of [
      '*',
      'localhost:8080',
      'C:/data (Read and write)',
      '/cache/tool.jar · C:/pack (The same run without asking)',
      'Matches almost any site',
    ]) {
      expect(access()).toContain(entry);
    }
  });

  it('should_tell_the_core_nothing_when_the_user_refuses', async () => {
    const { onConfirmed, onOpenChange } = await mount();

    refuse().click();

    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    expect(commands.confirmPluginPermissions).not.toHaveBeenCalled();
    expect(onConfirmed).not.toHaveBeenCalled();
  });

  it('should_confirm_once_exactly_what_was_shown_when_the_user_agrees', async () => {
    const saved = deferred<null>();
    commands.confirmPluginPermissions.mockReturnValue(saved.promise);
    const { onConfirmed } = await mount();

    allow().click();
    allow().click();
    await vi.waitFor(() =>
      expect(commands.confirmPluginPermissions).toHaveBeenCalled(),
    );
    expect(onConfirmed).not.toHaveBeenCalled();
    saved.resolve(null);

    await vi.waitFor(() => expect(onConfirmed).toHaveBeenCalledOnce());
    expect(commands.confirmPluginPermissions).toHaveBeenCalledOnce();
    expect(
      commands.confirmPluginPermissions.mock.calls[0]?.slice(0, 2),
    ).toEqual(['packwiz', 'first']);
  });

  it('should_stay_open_on_escape_while_the_answer_is_being_saved', async () => {
    const saved = deferred<null>();
    commands.confirmPluginPermissions.mockReturnValue(saved.promise);
    const { onConfirmed, onOpenChange } = await mount();
    const pressEscape = () =>
      document
        .querySelector('[role=dialog]')!
        .dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
        );

    allow().click();
    await vi.waitFor(() => expect(refuse().disabled).toBe(true));
    pressEscape();

    expect(onOpenChange).not.toHaveBeenCalled();

    saved.resolve(null);
    await vi.waitFor(() => expect(onConfirmed).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(refuse().disabled).toBe(false));
    pressEscape();

    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('should_show_the_plugin_again_when_it_changed_since_it_was_shown', async () => {
    commands.confirmPluginPermissions.mockRejectedValue({
      type: 'plugin',
      payload: {
        code: 'REPLACED_PLUGIN_CHANGED',
        payload: { pluginId: 'packwiz' },
      },
    });
    const { onConfirmed } = await mount();
    commands.previewPluginPermissions.mockResolvedValue(
      preview({
        token: 'second',
        manifest: {
          ...preview().manifest,
          allowedHosts: ['evil.example.com'],
        },
      }),
    );

    allow().click();

    await vi.waitFor(() =>
      expect(text()).toContain('The plugin changed after it was shown'),
    );
    // The second click of a double one, once the other preview is there.
    await vi.waitFor(() => expect(text()).toContain('evil.example.com'));
    allow().click();
    expect(allow().disabled).toBe(true);
    expect(commands.confirmPluginPermissions).toHaveBeenCalledOnce();

    await vi.waitFor(() => expect(allow().disabled).toBe(false));
    expect(onConfirmed).not.toHaveBeenCalled();
    allow().click();
    await vi.waitFor(() =>
      expect(commands.confirmPluginPermissions.mock.calls[1]?.[1]).toBe(
        'second',
      ),
    );
  });

  it('should_say_in_the_question_that_the_answer_could_not_be_saved', async () => {
    commands.confirmPluginPermissions.mockRejectedValue(new Error('locked'));
    const { onConfirmed } = await mount();

    allow().click();

    await vi.waitFor(() =>
      expect(document.querySelector('[role=dialog] [role=alert]')).toBeTruthy(),
    );
    expect(text()).toContain('Could not save your permission');
    expect(onConfirmed).not.toHaveBeenCalled();
  });

  it('should_tell_what_is_new_when_the_user_agreed_to_less_before', async () => {
    commands.previewPluginPermissions.mockResolvedValue(
      preview({
        settings,
        wideSettingsHosts: ['*'],
        newAccess: {
          ...settings,
          allowedHosts: [],
          localHosts: [],
          commandApprovals: [],
        },
        diff: {
          addedHostFunctions: [],
          removedHostFunctions: [],
          addedRisks: [],
          addedAllowedHosts: [{ entry: 'new.example.com', wide: false }],
          removedAllowedHosts: [],
          addedCapabilities: [],
          removedCapabilities: [],
          changedCapabilities: [],
          addsRisk: false,
          isEmpty: false,
        },
      }),
    );
    await mount();

    expect(text()).toContain('more than you allowed');
    expect(
      document.querySelector('[data-testid=plugin-update-diff]')?.textContent,
    ).toContain('new.example.com');
    expect(access()).toContain('New access');
    expect(access()).toContain('C:/data');
    // The plugin itself asks for more, so taking the folder away would not be enough.
    expect(decline()).toBeFalsy();
    expect(access()).toContain('You cannot refuse this access alone here');
    // Agreed to before: in the list of all the access only.
    expect(access()).not.toContain('localhost:8080');
    expect(access()).not.toContain('Matches almost any site');
    expect(text()).toContain("All the plugin's access");
  });

  describe('when only the settings give more', () => {
    beforeEach(() => {
      commands.previewPluginPermissions.mockResolvedValue(
        preview({
          settings,
          newAccess: settings,
          canDeclineNewAccess: true,
          diff: {
            addedHostFunctions: [],
            removedHostFunctions: [],
            addedRisks: [],
            addedAllowedHosts: [],
            removedAllowedHosts: [],
            addedCapabilities: [],
            removedCapabilities: [],
            changedCapabilities: [],
            addsRisk: false,
            isEmpty: true,
          },
        }),
      );
    });

    it('should_keep_declining_out_of_reach_right_after_the_question_shows', async () => {
      await show();

      decline()!.click();

      expect(decline()!.disabled).toBe(true);
      expect(commands.declineNewPluginAccess).not.toHaveBeenCalled();
      await vi.waitFor(() => expect(decline()!.disabled).toBe(false));
    });

    it('should_enable_without_the_new_access_when_the_user_declines_it', async () => {
      const { onConfirmed } = await mount();
      await vi.waitFor(() => expect(document.activeElement).toBe(refuse()));

      decline()!.click();
      allow().click();

      await vi.waitFor(() => expect(onConfirmed).toHaveBeenCalledOnce());
      expect(commands.declineNewPluginAccess).toHaveBeenCalledOnce();
      expect(
        commands.declineNewPluginAccess.mock.calls[0]?.slice(0, 2),
      ).toEqual(['packwiz', 'first']);
      expect(commands.confirmPluginPermissions).not.toHaveBeenCalled();
    });

    it('should_say_the_plugin_is_not_enabled_when_the_access_could_not_be_taken_out', async () => {
      commands.declineNewPluginAccess.mockRejectedValue(new Error('locked'));
      const { onConfirmed } = await mount();

      decline()!.click();

      await vi.waitFor(() =>
        expect(text()).toContain('so the plugin was not enabled'),
      );
      expect(decline()!.disabled).toBe(true);
      expect(onConfirmed).not.toHaveBeenCalled();
    });
  });
});
