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

    const { hookError, instanceId } = event;

    void nameOf(instanceId).then((name) => {
      showToast({
        title: t('events.postExitHookFailed'),
        description: `${name}: ${getTranslatedError(
          { type: 'hook', payload: hookError },
          t,
        )}`,
        variant: 'destructive',
      });
    });
  });
};
