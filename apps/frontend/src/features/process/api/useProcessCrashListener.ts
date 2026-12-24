import { useTranslation } from '@/shared/i18n';
import { showToast } from '@/shared/ui-kit';
import { isNil } from '@/shared/utils';

import type { ProcessEvent } from '../model/processEvent';

import { useProcessEventListener } from './useProcessEventListener';

export const useProcessCrashListener = () => {
  const [{ t }] = useTranslation();

  useProcessEventListener((event: ProcessEvent) => {
    if (event.event !== 'finished' || !event.crashed) {
      return;
    }

    showToast({
      title: isNil(event.exitCode)
        ? t('events.gameCrashed')
        : t('events.gameCrashedCode', { code: event.exitCode }),
      variant: 'destructive',
    });
  });
};
