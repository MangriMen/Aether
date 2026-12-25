import { useNavigate } from '@solidjs/router';

import { useProcessEventListener } from '@/features/process';
import { useTranslation } from '@/shared/i18n';

import { INSTANCE_ROUTES } from '../model/instanceRoutes';
import { showGameCrashed } from '../ui/showGameCrashed';
import { useInstanceName } from './useInstanceName';

export const useProcessCrashListener = () => {
  const [{ t }] = useTranslation();
  const navigate = useNavigate();
  const nameOf = useInstanceName();

  useProcessEventListener((event) => {
    if (event.event !== 'finished' || !event.crashed) {
      return;
    }

    const { instanceId, exitCode } = event;

    void nameOf(instanceId).then((instanceName) => {
      showGameCrashed({
        instanceName,
        exitCode,
        onOpenLogs: () => navigate(INSTANCE_ROUTES.INSTANCE_LOGS(instanceId)),
        t,
      });
    });
  });
};
