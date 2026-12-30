import type { ComponentProps } from '@solidjs/web';

import { For, type Component, omit } from 'solid-js';

import { TechnicalText, type CommandApproval } from '@/features/plugins';
import { formatTime } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import { Button, FieldLabel } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

const SHORT_HASH_LENGTH = 12;

export type PluginCommandApprovalsSectionProps = ComponentProps<'div'> & {
  approvals: readonly CommandApproval[];
  /** Takes one back: the plugin is asked about it again next time. */
  onRevoke: (approval: CommandApproval) => void;
  disabled?: boolean;
};

/** The programs the user let a plugin run for good, each with a way to take it back. */
export const PluginCommandApprovalsSection: Component<
  PluginCommandApprovalsSectionProps
> = (props) => {
  const others = omit(props, 'approvals', 'onRevoke', 'disabled', 'class');
  const [{ t, locale }] = useTranslation();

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
              <div class='min-w-0 flex flex-col'>
                <TechnicalText class='text-sm' value={approval.jar} />
                <span class='text-xs wrap-anywhere text-muted-foreground'>
                  {t('pluginSettings.commandApprovals.details', {
                    hash: approval.jarSha256.slice(0, SHORT_HASH_LENGTH),
                    date: formatTime(approval.approvedAt, locale()),
                  })}
                  <For each={approval.jvmOptions}>
                    {(option) => (
                      <>
                        {' · '}
                        <TechnicalText value={option} />
                      </>
                    )}
                  </For>
                </span>
              </div>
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
      </ul>
    </div>
  );
};
