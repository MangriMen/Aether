import type { Component } from 'solid-js';

import { createSignal, onSettled, Show } from 'solid-js';

import { formatBytes } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui-kit';
import { cn, isNil } from '@/shared/utils';

import type {
  CommandAnswer,
  PendingCommandApproval,
} from '../model/commandApproval';

import {
  useAnswerCommandApproval,
  useCommandApprovals,
} from '../api/commandApprovalQueries';
import { useAnsweredPlugin } from '../api/pluginQueries';
import { secondsLeft } from '../model/commandApproval';
import {
  PLUGIN_DIALOG_CLASS,
  PLUGIN_DIALOG_TITLE_CLASS,
} from '../model/dialogLayout';
import { getPluginLabel } from '../model/plugin';
import { CommandApprovalDetails } from './CommandApprovalDetails';
import { CommandDetail } from './CommandDetail';
import { DialogScrollArea } from './DialogScrollArea';

/** How long an allow stays out of reach once a question shows. */
const ARM_DELAY_MS = 700;

const CommandApprovalBody: Component<{
  approval: PendingCommandApproval;
  queued: number;
  /** An answer is on its way. */
  busy: boolean;
  onAnswer: (answer: CommandAnswer) => void;
}> = (props) => {
  const [{ t, locale }] = useTranslation();

  const [now, setNow] = createSignal(Date.now());
  onSettled(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  });

  // The next question takes the place of this one at once, so a second click meant for the
  // last one must not reach it: an allow waits a moment after a question appears.
  const [armed, setArmed] = createSignal(false);
  onSettled(() => {
    const armTimer = setTimeout(() => setArmed(true), ARM_DELAY_MS);
    return () => clearTimeout(armTimer);
  });

  const [denyButton, setDenyButton] = createSignal<HTMLButtonElement>();
  // Enter must never land on "always": the safe answer holds the focus.
  onSettled(() => {
    const focusTimer = setTimeout(() => denyButton()?.focus(), 0);
    return () => clearTimeout(focusTimer);
  });

  const plugin = useAnsweredPlugin(() => props.approval.pluginId);
  const pluginLabel = () =>
    getPluginLabel(
      props.approval.pluginId,
      plugin.data()?.manifest.metadata.name,
    );

  const program = () => {
    const jar = props.approval.jar;

    if (!jar) {
      return (
        props.approval.target ?? t('plugin.commandApproval.unknownProgram')
      );
    }

    return jar.pluginPath;
  };

  const programSize = () => {
    const size = props.approval.jar?.size;

    return size ? formatBytes(size, locale()) : undefined;
  };

  // Without a jar the core has read no file: the line is the plugin's own words.
  const isUnverified = () =>
    !props.approval.jar && props.approval.target !== null;

  const onceOnlyText = () => {
    const reason = props.approval.onceOnly;

    if (!reason) {
      return undefined;
    }

    // The reason never carries the option itself: it can hold a token, and the open text is
    // not folded. The option is in the folded details.
    return t(`plugin.commandApproval.onceOnly.${reason.code}`);
  };

  const timeLeft = () => {
    const total = secondsLeft(props.approval.expiresAt, now());

    return t('plugin.commandApproval.expires', {
      time: `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`,
    });
  };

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
            and its command line stays folded, for it can hold a token. The height is limited:
            the text is the plugin's and must not push the question away. */}
        <dl class='max-h-16 rounded-md bg-surface px-3 py-2 shrink-0 overflow-y-auto border'>
          <CommandDetail
            label={t(
              isUnverified()
                ? 'plugin.commandApproval.programUnverified'
                : 'plugin.commandApproval.program',
            )}
            values={[program()]}
            note={programSize()}
            warn={isUnverified()}
          />
        </dl>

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

  // Keyed by id, not by the object: the object may change, and a refetch with the same first
  // request must not remount the dialog (which would restart its arming timer).
  return (
    <Show when={current()?.requestId} keyed>
      {(requestId) => (
        <Show when={current()}>
          {(approval) => (
            <Dialog
              open
              // Closing the dialog any way but a button (Esc, the backdrop) is a denial.
              onOpenChange={(open) => {
                if (!open) {
                  send(requestId, 'deny');
                }
              }}
            >
              <DialogContent class={PLUGIN_DIALOG_CLASS}>
                <CommandApprovalBody
                  approval={approval()}
                  queued={pending().length - 1}
                  busy={answer.isPending}
                  onAnswer={(value) => send(requestId, value)}
                />
              </DialogContent>
            </Dialog>
          )}
        </Show>
      )}
    </Show>
  );
};
