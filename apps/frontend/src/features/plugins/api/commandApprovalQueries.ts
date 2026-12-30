import { useMutation, useQueryClient } from '@tanstack/solid-query';

import { isLauncherError } from '@/features/errors';
import { pluginsCommands } from '@/platform/ipc';
import { useAnsweredQuery } from '@/shared/query';

import type { CommandAnswer } from '../model/commandApproval';

import { byExpiry } from '../model/commandApproval';
import { pluginKeys } from './pluginQueryKeys';
import { pluginsCache } from './pluginsCache';

/** The commands plugins wait to run. The event only says that the list changed. */
export const useCommandApprovals = () =>
  useAnsweredQuery(() => ({
    queryKey: pluginKeys.commandApprovals(),
    queryFn: async () =>
      byExpiry(await pluginsCommands.listPendingCommandApprovals()),
    staleTime: 0,
  }));

/** The question closed before the answer arrived: answered elsewhere, timed out, or its plugin stopped. */
export const isQuestionGone = (err: unknown): boolean =>
  isLauncherError(err) &&
  err.type === 'plugin' &&
  err.payload.code === 'COMMAND_APPROVAL_NOT_FOUND';

/** The question itself shows a failure: a toast would be out of reach under it. */
export const useAnswerCommandApproval = () => {
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationFn: ({
      requestId,
      answer,
    }: {
      requestId: string;
      answer: CommandAnswer;
    }) => pluginsCommands.answerCommandApproval(requestId, answer),
    onSettled: () => pluginsCache.invalidate.commandApprovals(queryClient),
  }));
};
