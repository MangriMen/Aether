import { createRoot } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  deliver: undefined as ((e: { payload: unknown }) => void) | undefined,
  show: vi.fn(),
  language: 'en',
}));

vi.mock('@tanstack/solid-query', () => ({ useQueryClient: () => ({}) }));
vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: vi.fn(),
  UserAttentionType: {},
}));
vi.mock('@/platform/ipc', () => ({
  pluginsEvents: { pluginEventDto: {} },
  useReadyEventListener: (_: unknown, cb: typeof mocks.deliver) => {
    mocks.deliver = cb;

    return Promise.resolve(true);
  },
}));
vi.mock('@/shared/i18n', () => ({
  useTranslation: () => [{ t: (key: string) => `${mocks.language}:${key}` }],
}));
vi.mock('@/shared/log', () => ({ logDebug: vi.fn(), logError: vi.fn() }));
vi.mock('../pluginsCache', () => ({
  pluginsCache: {
    invalidate: { all: vi.fn(), full: vi.fn(), commandApprovals: vi.fn() },
    getData: { label: vi.fn() },
  },
}));
vi.mock('../../ui/showCommandNotAnswered', () => ({
  showCommandNotAnswered: mocks.show,
  closeCommandNotAnswered: vi.fn(),
}));

import { usePluginEventListener } from '../usePluginEventListener';

describe('usePluginEventListener', () => {
  it('should_pass_the_unanswered_command_text_to_be_read_when_shown', () => {
    createRoot(() => usePluginEventListener());

    mocks.deliver!({
      payload: {
        type: 'command_approval_resolved',
        pluginId: 'packwiz',
        outcome: 'timed_out',
      },
    });
    mocks.language = 'ru';

    const [, text] = mocks.show.mock.lastCall!;
    expect(text.title()).toBe('ru:plugin.commandApproval.notAnsweredTitle');
    expect(text.description()).toBe('ru:plugin.commandApproval.notAnswered');
  });
});
