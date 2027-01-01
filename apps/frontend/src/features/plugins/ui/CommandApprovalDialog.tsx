import type { Component } from 'solid-js';

import { Show } from 'solid-js';

import { InlineError } from '@/features/errors';
import { useTranslation } from '@/shared/i18n';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogScrollArea,
  DialogTitle,
} from '@/shared/ui-kit';
import { cn, isNil } from '@/shared/utils';

import type {
  CommandAnswer,
  PendingCommandApproval,
} from '../model/commandApproval';

import {
  isQuestionGone,
  useAnswerCommandApproval,
  useCommandApprovals,
} from '../api/commandApprovalQueries';
import { useAnsweredPlugin } from '../api/pluginQueries';
import { useCommandApprovalGuard } from '../lib/useCommandApprovalGuard';
import {
  formatMinutesSeconds,
  getProgram,
  getProgramLabel,
  isUnverifiedProgram,
  secondsLeft,
} from '../model/commandApproval';
import {
  PLUGIN_DIALOG_CLASS,
  PLUGIN_DIALOG_TITLE_CLASS,
} from '../model/dialogLayout';
import { getPluginLabel } from '../model/plugin';
import { CommandApprovalDetails } from './CommandApprovalDetails';
import { CommandPlate } from './CommandPlate';

const CommandApprovalBody: Component<{
  approval: PendingCommandApproval;
  queued: number;
  /** An answer is on its way. */
  busy: boolean;
  /** Why the last answer was not taken. */
  failure: Error | null;
  onAnswer: (answer: CommandAnswer) => void;
}> = (props) => {
  const [{ t, locale }] = useTranslation();

  const { now, armed, setDenyButton } = useCommandApprovalGuard();

  const plugin = useAnsweredPlugin(() => props.approval.pluginId);
  const pluginLabel = () =>
    getPluginLabel(
      props.approval.pluginId,
      plugin.data()?.manifest.metadata.name,
    );

  const onceOnlyText = () => {
    const reason = props.approval.onceOnly;

    if (!reason) {
      return undefined;
    }

    // The reason never carries the option itself: it can hold a token, and the open text is
    // not folded. The option is in the folded details.
    return t(`plugin.commandApproval.onceOnly.${reason.code}`);
  };

  const timeLeft = () =>
    t('plugin.commandApproval.expires', {
      time: formatMinutesSeconds(secondsLeft(props.approval.expiresAt, now())),
    });

  return (
    <>
      <DialogHeader>
        {/* Lower than in the other windows: the danger text below must fit at the minimum
            window size. */}
        <DialogTitle class={cn(PLUGIN_DIALOG_TITLE_CLASS, 'max-h-20')}>
          {t('plugin.commandApproval.title', { plugin: pluginLabel() })}
        </DialogTitle>
      </DialogHeader>

      <DialogScrollArea>
        {/* Not folded: the program is named in sight. One the core could not tell says so,
            and its command line stays folded, for it can hold a token. */}
        <CommandPlate
          label={getProgramLabel(props.approval, t, locale())}
          value={getProgram(props.approval, t)}
          warn={isUnverifiedProgram(props.approval)}
        />
        {/* Questions about two instances would look the same without it. */}
        <CommandPlate
          label={t('plugin.commandApproval.folder')}
          value={props.approval.currentDir}
        />

        <DialogDescription>
          {t('plugin.commandApproval.description', { plugin: pluginLabel() })}
        </DialogDescription>

        <Show
          when={onceOnlyText()}
          fallback={
            <p class='text-xs text-muted-foreground'>
              {t('plugin.commandApproval.alwaysHint')}
            </p>
          }
        >
          {(text) => (
            <p class='text-xs text-muted-foreground'>
              {t('plugin.commandApproval.onceOnlyPrefix')} {text()}
            </p>
          )}
        </Show>

        <CommandApprovalDetails approval={props.approval} />
      </DialogScrollArea>

      <div class='gap-3 flex flex-col'>
        <Show when={props.failure}>
          {(error) => (
            <InlineError
              role='alert'
              error={error()}
              fallback={t('plugin.commandApproval.answerError')}
            />
          )}
        </Show>

        <p class='text-xs text-muted-foreground'>
          {timeLeft()}
          <Show when={props.queued > 0}>
            {' · '}
            {t('plugin.commandApproval.queue', { count: props.queued })}
          </Show>
        </p>

        {/* One weight for all three: the question came by itself. */}
        <DialogFooter>
          <Button
            ref={setDenyButton}
            variant='secondary'
            disabled={props.busy}
            onClick={() => props.onAnswer('deny')}
          >
            {t('plugin.commandApproval.deny')}
          </Button>
          <Button
            variant='secondary'
            disabled={props.busy || !armed() || !isNil(props.approval.onceOnly)}
            onClick={() => props.onAnswer('always')}
          >
            {t('plugin.commandApproval.always')}
          </Button>
          <Button
            variant='secondary'
            disabled={props.busy || !armed()}
            onClick={() => props.onAnswer('once')}
          >
            {t('plugin.commandApproval.once')}
          </Button>
        </DialogFooter>
      </div>
    </>
  );
};

/** Asks about the oldest command a plugin waits to run; the next one follows once it is answered. */
export const CommandApprovalDialog: Component = () => {
  const approvals = useCommandApprovals();
  const answer = useAnswerCommandApproval();

  const pending = () => approvals.data() ?? [];
  const current = () => pending()[0];

  const send = (requestId: string, value: CommandAnswer) => {
    void answer.mutate({ requestId, answer: value });
  };

  /** Why the last answer to this very question was not taken. */
  const failure = (requestId: string) =>
    answer.variables?.requestId === requestId && !isQuestionGone(answer.error)
      ? answer.error
      : null;

  // One dialog for the whole queue, so that after the last question the focus goes back to where
  // it was before the first.
  return (
    <Show when={current()}>
      {(approval) => (
        <Dialog
          open
          coversToasts
          // Closing the dialog any way but a button (Esc, the backdrop) is a denial.
          onOpenChange={(open) => {
            if (!open) {
              send(approval().requestId, 'deny');
            }
          }}
        >
          <DialogContent class={PLUGIN_DIALOG_CLASS}>
            {/* Keyed by id, not by the object: the object may change, and a refetch with the same
                first request must not restart the arming timer. */}
            <Show when={approval().requestId} keyed>
              {(requestId) => (
                <CommandApprovalBody
                  approval={approval()}
                  queued={pending().length - 1}
                  busy={answer.isPending}
                  failure={failure(requestId)}
                  onAnswer={(value) => send(requestId, value)}
                />
              )}
            </Show>
          </DialogContent>
        </Dialog>
      )}
    </Show>
  );
};
