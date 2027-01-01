import { flush } from 'solid-js';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { closeToast, showToast, Toaster } from '@/shared/ui-kit';
import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import type { PendingCommandApproval } from '../../model/commandApproval';

const commands = vi.hoisted(() => ({
  listPendingCommandApprovals: vi.fn(),
  answerCommandApproval: vi.fn(),
  get: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  pluginsCommands: commands,
}));

const { pluginsCache } = await import('../../api/pluginsCache');
const { CommandApprovalDialog } = await import('../CommandApprovalDialog');

const calls = deferredCalls<PendingCommandApproval[]>(
  commands.listPendingCommandApprovals,
);

const queryTest = setupQueryTest();

const approval = (
  overrides: Partial<PendingCommandApproval> = {},
): PendingCommandApproval => ({
  requestId: 'r1',
  pluginId: 'packwiz',
  java: 'C:/java/bin/java.exe',
  currentDir: 'C:/cache',
  options: [],
  target: '#/cache/a.jar',
  rest: ['--token', 'secret-token'],
  jar: { pluginPath: '/cache/a.jar', sha256: 'abc', size: 100 },
  onceOnly: null,
  expiresAt: new Date(Date.now() + 300_000).toISOString(),
  ...overrides,
});

const button = (label: string) =>
  [...document.querySelectorAll('button')].find((b) =>
    b.textContent?.includes(label),
  );

/** Mounts the dialog and gives the first list, so a question shows. */
const mountAnswered = async (list: PendingCommandApproval[]) => {
  const mounted = queryTest.mount(() => <CommandApprovalDialog />);

  await calls.answer(0, list);
  await waitUntil(() => expect(button('Deny')).toBeDefined());

  return mounted;
};

const ARM_DELAY_MS = 700;

/** Runs the timers past the delay an allow waits after a question shows. */
const waitArmed = async () => {
  await vi.advanceTimersByTimeAsync(ARM_DELAY_MS);
  flush();
  await waitUntil(() => expect(button('Allow once')?.disabled).toBe(false));
};

describe('CommandApprovalDialog', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => void vi.useRealTimers());
    commands.answerCommandApproval.mockReset();
    commands.answerCommandApproval.mockResolvedValue(null);
    commands.get.mockReset();
    commands.get.mockResolvedValue({
      manifest: { metadata: { id: 'packwiz', name: 'Packwiz Importer' } },
    });
  });

  it('names the plugin by its name and id', async () => {
    await mountAnswered([approval()]);

    await waitUntil(() =>
      expect(document.body.textContent).toContain('Packwiz Importer (packwiz)'),
    );
  });

  it('should_show_no_dialog_before_the_answer', () => {
    queryTest.mount(() => <CommandApprovalDialog />);

    expect(button('Deny')).toBeUndefined();
    queryTest.expectNothingLeaked();
  });

  it('should_keep_both_allows_out_of_reach_right_after_a_question_shows', async () => {
    await mountAnswered([approval()]);

    expect(button('Allow once')?.disabled).toBe(true);
    expect(button('Always allow')?.disabled).toBe(true);
    expect(button('Deny')?.disabled).toBe(false);

    await vi.advanceTimersByTimeAsync(ARM_DELAY_MS / 2);
    flush();

    expect(button('Allow once')?.disabled).toBe(true);

    await waitArmed();

    expect(button('Always allow')?.disabled).toBe(false);
    queryTest.expectNothingLeaked();
  });

  it.each([
    ['Deny', 'deny'],
    ['Allow once', 'once'],
    ['Always allow', 'always'],
  ])(
    'should_send_the_answer_of_the_%s_button_for_the_question_shown',
    async (label, answer) => {
      await mountAnswered([approval()]);
      await waitArmed();

      button(label)!.click();

      await vi.waitFor(() =>
        expect(commands.answerCommandApproval).toHaveBeenCalledExactlyOnceWith(
          'r1',
          answer,
        ),
      );
      // The answer settles with a new read of the list: take it, so it does not reach the next test.
      await calls.answer(1, []);
    },
  );

  it('should_deny_when_the_dialog_is_closed_with_escape', async () => {
    await mountAnswered([approval()]);

    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    flush();

    await vi.waitFor(() =>
      expect(commands.answerCommandApproval).toHaveBeenCalledExactlyOnceWith(
        'r1',
        'deny',
      ),
    );
    await calls.answer(1, []);
  });

  it('should_deny_when_the_dialog_is_closed_with_its_close_button', async () => {
    await mountAnswered([approval()]);

    button('Close')!.click();

    await vi.waitFor(() =>
      expect(commands.answerCommandApproval).toHaveBeenCalledExactlyOnceWith(
        'r1',
        'deny',
      ),
    );
    await calls.answer(1, []);
  });

  it('should_stand_above_the_toasts_until_it_is_answered', async () => {
    queryTest.mount(() => (
      <>
        <CommandApprovalDialog />
        <Toaster />
      </>
    ));
    const toastId = showToast({ description: 'failed', variant: 'error' });
    onTestFinished(() => void closeToast(toastId));
    const toast = () => document.querySelector('[role=status]');
    await waitUntil(() => expect(toast()).toBeTruthy());
    expect(toast()?.closest('.fixed')?.classList).toContain('z-100');

    await calls.answer(0, [approval()]);
    await waitUntil(() => expect(button('Deny')).toBeDefined());

    expect(toast()?.closest('.fixed')?.classList).toContain('z-40');
    expect(toast()?.closest('[inert]')).toBeTruthy();

    button('Deny')!.click();
    await calls.answer(1, []);

    await waitUntil(() => expect(toast()?.closest('[inert]')).toBeNull());
    expect(toast()?.closest('.fixed')?.classList).toContain('z-100');
  });

  it('should_disable_every_button_while_an_answer_is_on_its_way', async () => {
    commands.answerCommandApproval.mockReturnValue(new Promise(() => {}));
    await mountAnswered([approval()]);
    await waitArmed();

    button('Deny')!.click();

    await waitUntil(() => {
      expect(button('Deny')?.disabled).toBe(true);
      expect(button('Allow once')?.disabled).toBe(true);
    });
  });

  it('should_say_in_the_question_that_the_answer_was_not_taken', async () => {
    commands.answerCommandApproval.mockRejectedValue(new Error('locked'));
    await mountAnswered([approval()]);
    await waitArmed();

    button('Allow once')!.click();
    // The question is still there when the list is read again.
    await calls.answer(1, [approval()]);

    await waitUntil(() =>
      expect(
        document.querySelector('[role=dialog] [role=alert]')?.textContent,
      ).toContain('Could not send the answer'),
    );
    await waitUntil(() => expect(button('Deny')?.disabled).toBe(false));
  });

  it('should_not_offer_always_when_only_once_is_allowed', async () => {
    await mountAnswered([
      approval({ onceOnly: { code: 'JAR_HAS_CLASS_PATH' } }),
    ]);
    await waitArmed();

    expect(button('Always allow')?.disabled).toBe(true);
  });

  it.each([
    [
      'UNCHECKED_ARGUMENT' as const,
      'The arguments have a path to a folder, a network path or something the launcher cannot check.',
    ],
    [
      'UNCHECKED_FILES' as const,
      'Files the program may load could not be checked.',
    ],
  ])('should_say_why_always_is_not_offered_when_%s', async (code, text) => {
    await mountAnswered([approval({ onceOnly: { code } })]);

    expect(document.body.textContent).toContain(text);
  });

  it('names the program and its folder without unfolding the details', async () => {
    await mountAnswered([approval({ currentDir: 'C:/instances/pack' })]);

    const details = document.querySelector('details')!;
    const text = document.body.textContent ?? '';
    const outside = text.replace(details.textContent ?? '', '');

    expect(outside).toContain('/cache/a.jar');
    expect(outside).toContain('C:/instances/pack');
    expect(outside).not.toContain('secret-token');
  });

  it('marks a program the core has read no file of', async () => {
    await mountAnswered([
      approval({ jar: null, onceOnly: { code: 'TARGET_NOT_IN_CACHE' } }),
    ]);

    expect(document.body.textContent).toContain('Program (not verified)');
  });

  it('should_keep_an_option_value_out_of_the_open_text', async () => {
    await mountAnswered([
      approval({
        options: [],
        target: null,
        rest: ['-Dapi.token=abc123', '-jar', '#/cache/a.jar'],
        onceOnly: { code: 'UNLISTED_OPTION', option: '-Dapi.token=abc123' },
      }),
    ]);

    const details = document.querySelector('details')!;
    const text = document.body.textContent ?? '';
    const outside = text.replace(details.textContent ?? '', '');

    expect(outside).not.toContain('abc123');
    // Folded, not lost: the user can read it, and the open text says why it asks each time.
    expect(details.textContent).toContain('-Dapi.token=abc123');
    expect(outside).toContain(
      'A Java option the launcher does not know can run extra code.',
    );
  });

  it('should_not_remount_or_disarm_when_a_request_is_appended_at_the_end', async () => {
    const first = approval();
    const { client } = await mountAnswered([first]);
    await waitArmed();
    const allow = button('Allow once');

    void pluginsCache.invalidate.commandApprovals(client);
    await calls.answer(1, [first, approval({ requestId: 'r2' })]);
    await waitUntil(() =>
      expect(document.body.textContent).toContain('1 more'),
    );

    expect(button('Allow once')).toBe(allow);
    expect(allow?.disabled).toBe(false);
    queryTest.expectNothingLeaked();
  });

  it('should_not_remount_or_disarm_when_a_refetch_changes_the_first_request', async () => {
    const first = approval();
    const { client } = await mountAnswered([first]);
    await waitArmed();
    const allow = button('Allow once');

    void pluginsCache.invalidate.commandApprovals(client);
    // An equal answer would keep the old object, and nothing would be redrawn at all.
    await calls.answer(1, [{ ...first, currentDir: 'C:/other' }]);
    await waitUntil(() =>
      expect(document.body.textContent).toContain('C:/other'),
    );

    expect(button('Allow once')).toBe(allow);
    expect(allow?.disabled).toBe(false);
    queryTest.expectNothingLeaked();
  });

  it('should_disarm_the_buttons_again_when_the_first_request_changes', async () => {
    const { client } = await mountAnswered([approval()]);
    await waitArmed();

    void pluginsCache.invalidate.commandApprovals(client);
    await calls.answer(1, [approval({ requestId: 'r2' })]);

    await waitUntil(() => expect(button('Allow once')?.disabled).toBe(true));
    queryTest.expectNothingLeaked();
  });
});
