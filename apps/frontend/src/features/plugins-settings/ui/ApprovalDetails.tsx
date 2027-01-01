import { For, type Component } from 'solid-js';

import { TechnicalText, type CommandApproval } from '@/features/plugins';
import { formatTime } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';

import type { AccessMark } from '../model/unagreedAccess';

import { UnagreedNote } from './UnagreedNote';

const SHORT_HASH_LENGTH = 12;

export type ApprovalDetailsProps = {
  approval: CommandApproval;
  mark: AccessMark | undefined;
};

/** Which program an approval is for, and in which folder it runs. */
export const ApprovalDetails: Component<ApprovalDetailsProps> = (props) => {
  const [{ t, locale }] = useTranslation();

  return (
    <div class='min-w-0 flex flex-col'>
      <TechnicalText class='text-sm' value={props.approval.jar} />
      <TechnicalText class='text-sm' value={props.approval.currentDir} />
      <span class='text-xs wrap-anywhere text-muted-foreground'>
        {t('pluginSettings.commandApprovals.details', {
          hash: props.approval.jarSha256.slice(0, SHORT_HASH_LENGTH),
          date: formatTime(props.approval.approvedAt, locale()),
        })}
        <For each={props.approval.jvmOptions}>
          {(option) => (
            <>
              {' · '}
              <TechnicalText value={option} />
            </>
          )}
        </For>
      </span>
      <UnagreedNote class='px-0' mark={props.mark} />
    </div>
  );
};
