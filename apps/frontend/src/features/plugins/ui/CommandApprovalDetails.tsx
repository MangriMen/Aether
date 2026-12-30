import { Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';

import type { PendingCommandApproval } from '../model/commandApproval';

import { CommandDetail } from './CommandDetail';

/** The rest of the command, folded: it can hold a token. */
export const CommandApprovalDetails: Component<{
  approval: PendingCommandApproval;
}> = (props) => {
  const [{ t }] = useTranslation();

  return (
    // `shrink-0`: in the scrolling column it must be scrolled, not squeezed.
    // `tabindex`: the dialog's focus trap counts `details` itself as a stop and would put it
    // first, where focusing it does nothing and Tab never wraps. Focusable, it keeps its place.
    <details
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabindex={0}
      class='
        rounded-sm text-sm shrink-0
        focus-visible:ring-ring focus-visible:ring-2
        focus-visible:outline-none focus-visible:ring-inset
      '
    >
      <summary
        class='
          rounded-sm cursor-pointer text-muted-foreground
          focus-visible:ring-ring focus-visible:ring-2
          focus-visible:outline-none focus-visible:ring-inset
        '
      >
        {t('plugin.commandApproval.details')}
      </summary>
      <dl class='mt-3 gap-3 flex flex-col'>
        <Show when={props.approval.jar}>
          {(jar) => (
            <CommandDetail
              label={t('plugin.commandApproval.sha')}
              values={[jar().sha256]}
            />
          )}
        </Show>
        <CommandDetail
          label={t('plugin.commandApproval.java')}
          values={[props.approval.java]}
        />
        <CommandDetail
          label={t('plugin.commandApproval.folder')}
          values={[props.approval.currentDir]}
        />
        <Show when={props.approval.options.length > 0}>
          <CommandDetail
            label={t('plugin.commandApproval.options')}
            values={props.approval.options}
          />
        </Show>
        <Show when={props.approval.rest.length > 0}>
          <CommandDetail
            label={t('plugin.commandApproval.arguments', {
              count: props.approval.rest.length,
            })}
            values={props.approval.rest}
          />
        </Show>
      </dl>
    </details>
  );
};
