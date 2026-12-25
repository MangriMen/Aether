import { getTranslatedError } from '@/features/errors';
import { useProcessEventListener } from '@/features/process';
import { useTranslation } from '@/shared/i18n';
import { showToast } from '@/shared/ui-kit';

import { useInstanceName } from './useInstanceName';

/** The post-exit command could not run: the message names the instance, the program and the OS reason only. */
export const usePostExitHookFailedListener = () => {
  const [{ t }] = useTranslation();
  const nameOf = useInstanceName();

  useProcessEventListener((event) => {
    if (event.event !== 'post_exit_hook_failed' || !event.hookError) {
      return;
    }

    showToast({
      title: t('events.postExitHookFailed'),
      description: `${nameOf(event.instanceId)}: ${getTranslatedError(
        { type: 'hook', payload: event.hookError },
        t,
      )}`,
      variant: 'destructive',
    });
  });
};
