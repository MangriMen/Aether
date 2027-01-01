import type { ComponentProps } from '@solidjs/web';

import { For, type Component, omit } from 'solid-js';

import type { CommandApproval } from '@/features/plugins';

import { useTranslation } from '@/shared/i18n';
import { Button, FieldLabel } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useFocusAfterRevoke } from '../lib/useFocusAfterRevoke';
import { getApprovalMark } from '../model/unagreedAccess';
import { ApprovalDetails } from './ApprovalDetails';

export type PluginCommandApprovalsSectionProps = ComponentProps<'div'> & {
  approvals: readonly CommandApproval[];
  /** Those of the saved ones the user has not agreed to. */
  unagreed: readonly CommandApproval[];
  /** Saved ones `approvals` leaves out, as the plugin gets none of them: nothing to take back. */
  withheld: readonly CommandApproval[];
  /** Takes one back: the plugin is asked about it again next time. */
  onRevoke: (approval: CommandApproval) => void;
  disabled?: boolean;
  /** Takes the focus when the last run is taken back and the section goes. */
  returnFocusTo?: () => HTMLElement | undefined;
};

/** The runs of programs the user always allows a plugin, each with a way to take it back. */
export const PluginCommandApprovalsSection: Component<
  PluginCommandApprovalsSectionProps
> = (props) => {
  const others = omit(
    props,
    'approvals',
    'unagreed',
    'withheld',
    'onRevoke',
    'disabled',
    'returnFocusTo',
    'class',
  );
  const [{ t }] = useTranslation();

  const focus = useFocusAfterRevoke(
    () => props.disabled,
    () => props.returnFocusTo?.(),
  );

  return (
    <div
      ref={focus.setSection}
      class={cn(
        `
          gap-2 rounded-lg flex flex-col
          focus-visible:ring-ring focus-visible:ring-2
          focus-visible:outline-none focus-visible:ring-inset
        `,
        props.class,
      )}
      // Holds the focus while a run is taken back.
      tabindex={-1}
      role='group'
      aria-label={t('pluginSettings.commandApprovals.title')}
      {...others}
    >
      <FieldLabel>{t('pluginSettings.commandApprovals.title')}</FieldLabel>
      <span class='text-sm text-muted-foreground'>
        {t('pluginSettings.commandApprovals.description')}
      </span>
      <ul class='rounded-lg bg-surface flex shrink-0 flex-col divide-y border'>
        <For each={props.approvals}>
          {(approval) => (
            <li class='gap-3 px-3 py-2 flex items-center justify-between'>
              <ApprovalDetails
                approval={approval}
                mark={getApprovalMark(props.unagreed, approval)}
              />
              <Button
                size='sm'
                variant='outline'
                disabled={props.disabled}
                data-revoke=''
                onClick={(event: MouseEvent) => {
                  focus.holdFocus(event.currentTarget as HTMLElement);
                  props.onRevoke(approval);
                }}
              >
                {t('pluginSettings.commandApprovals.revoke')}
              </Button>
            </li>
          )}
        </For>
        <For each={props.withheld}>
          {(approval) => (
            <li class='px-3 py-2 flex'>
              <ApprovalDetails approval={approval} mark='access' />
            </li>
          )}
        </For>
      </ul>
    </div>
  );
};
