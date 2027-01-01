import type { ComponentProps } from '@solidjs/web';

import { For, type Component, omit } from 'solid-js';

import type { CommandApproval } from '@/features/plugins';

import { useTranslation } from '@/shared/i18n';
import { Button, FieldLabel } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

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
    'class',
  );
  const [{ t }] = useTranslation();

  return (
    <div class={cn('gap-2 flex flex-col', props.class)} {...others}>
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
                onClick={() => props.onRevoke(approval)}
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
