import { Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';

import type { PendingCommandApproval } from '../model/commandApproval';

import { CommandDetail } from './CommandDetail';
import { DialogDisclosure } from './DialogDisclosure';

/** The rest of the command, folded: it can hold a token. */
export const CommandApprovalDetails: Component<{
  approval: PendingCommandApproval;
}> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <DialogDisclosure label={t('plugin.commandApproval.details')}>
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
    </DialogDisclosure>
  );
};
