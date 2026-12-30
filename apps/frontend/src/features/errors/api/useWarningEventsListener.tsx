import { onSettled } from 'solid-js';

import type { WarningDto } from '@/platform/bindings/events';

import {
  eventsEvents,
  processCommands,
  useReadyEventListener,
} from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { logDebug, logError } from '@/shared/log';
import { showToast } from '@/shared/ui-kit';

import { getReasonDetails } from '../model/launcherError';
import { getTranslatedWarning } from '../model/translateError';
import { ErrorDetails } from '../ui/ErrorDetails';

type Warning = WarningDto;

// The backend hands the held notices out once, and a repeated ask returns none. Kept per module,
// not per mount, so that a remount of the listener does not ask while an ask is on its way or
// done; a failed ask is reset, so that a later mount tries again.
let noticesTaken = false;

// The instance is made all the same, and its picture can be set later. A warning that is not
// here waits to be read: it says that something did not happen.
const PASSING_WARNINGS = new Set<Warning['code']>([
  'INSTANCE_ICON_NOT_IMPORTED',
  'INSTANCE_ICON_TOO_LARGE',
  'INSTANCE_ICON_NOT_SUPPORTED',
]);

export const useWarningEventsListener = () => {
  const [{ t }] = useTranslation();

  const show = (warning: Warning) => {
    const details = getReasonDetails(warning);

    showToast({
      // Accessors: a shown message follows a change of language.
      title: () => t('warnings.title'),
      description: () => getTranslatedWarning(warning, t),
      action: details
        ? () => <ErrorDetails details={details} t={t} />
        : undefined,
      variant: 'warning',
      persistent: !PASSING_WARNINGS.has(warning.code),
    });
  };

  const listening = useReadyEventListener(eventsEvents.warningEventDto, (e) => {
    logDebug('[EVENT][DEBUG]', e);

    show(e.payload.warning);
  });

  const takeNotices = async () => {
    if (noticesTaken) {
      return;
    }

    noticesTaken = true;

    try {
      // After the listener is registered: what comes later is sent as events. Without a
      // listener the notices stay held on the backend for a later mount.
      if (!(await listening)) {
        noticesTaken = false;
        return;
      }

      for (const warning of await processCommands.takeSkippedHookNotices()) {
        show(warning);
      }
    } catch (error) {
      noticesTaken = false;
      logError('Failed to take the skipped post-exit hook notices:', error);
    }
  };

  onSettled(() => {
    void takeNotices();
  });
};
