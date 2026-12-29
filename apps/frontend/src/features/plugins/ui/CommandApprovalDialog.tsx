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
import { isNil } from '@/shared/utils';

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
import { getPluginLabel } from '../model/plugin';

/** How long an allow stays out of reach once a question shows. */
const ARM_DELAY_MS = 700;

const Detail: Component<{
  label: string | undefined;
  value: string | undefined;
  warn?: boolean;
}> = (props) => (
  <div class='gap-0.5 flex flex-col'>
    <dt
      class={[
        'text-xs',
        props.warn ? 'text-warning-soft-foreground' : 'text-muted-foreground',
      ]}
    >
      {props.label}
    </dt>
    <dd class='font-mono text-sm break-all'>{props.value}</dd>
  </div>
);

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

    return jar.size
      ? `${jar.pluginPath} (${formatBytes(jar.size, locale())})`
      : jar.pluginPath;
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
        <DialogTitle>
          {t('plugin.commandApproval.title', { plugin: pluginLabel() })}
        </DialogTitle>
        <DialogDescription>
          {t('plugin.commandApproval.description', { plugin: pluginLabel() })}
        </DialogDescription>
      </DialogHeader>

      {/* Not folded: the program is named in sight. One the core could not tell says so, and
          its command line stays folded, for it can hold a token. The height is limited: the
          text is the plugin's and must not push the question away. */}
      <dl class='max-h-24 overflow-y-auto shrink-0'>
        <Detail
          label={t(
            isUnverified()
              ? 'plugin.commandApproval.programUnverified'
              : 'plugin.commandApproval.program',
          )}
          value={program()}
          warn={isUnverified()}
        />
      </dl>

      <details class='text-sm'>
        <summary class='cursor-pointer text-muted-foreground'>
          {t('plugin.commandApproval.details')}
        </summary>
        <dl class='mt-3 gap-3 flex flex-col'>
          <Show when={props.approval.jar}>
            {(jar) => (
              <Detail
                label={t('plugin.commandApproval.sha')}
                value={jar().sha256}
              />
            )}
          </Show>
          <Detail
            label={t('plugin.commandApproval.java')}
            value={props.approval.java}
          />
          <Detail
            label={t('plugin.commandApproval.folder')}
            value={props.approval.currentDir}
          />
          <Show when={props.approval.options.length > 0}>
            <Detail
              label={t('plugin.commandApproval.options')}
              value={props.approval.options.join(' ')}
            />
          </Show>
          <Show when={props.approval.rest.length > 0}>
            <Detail
              label={t('plugin.commandApproval.arguments', {
                count: props.approval.rest.length,
              })}
              value={props.approval.rest.join(' ')}
            />
          </Show>
        </dl>
      </details>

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

      <p class='text-xs text-muted-foreground'>
        {timeLeft()}
        <Show when={props.queued > 0}>
          {' · '}
          {t('plugin.commandApproval.queue', { count: props.queued })}
        </Show>
      </p>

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
          disabled={props.busy || !armed()}
          onClick={() => props.onAnswer('once')}
        >
          {t('plugin.commandApproval.once')}
        </Button>
      </DialogFooter>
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
              <DialogContent>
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
