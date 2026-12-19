import type { Owner } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button, closeToast, showToast } from '@/shared/ui-kit';
import { createRootUnder } from '@/shared/utils';

/** @param owner - What the toast lives under: see `createRootUnder`. */
export const showPrefersReducedMotionInfo = (
  onEnableAnimations: () => void,
  owner: Owner | null,
) => {
  createRootUnder(owner, (dispose) => {
    const handleEnableAnimations = () => {
      closeToast(number);
      onEnableAnimations();
      dispose();
    };

    const [{ t }] = useTranslation();

    const number = showToast({
      title: <span>{t('settings.animationsDisabled')}</span>,
      description: (
        <div class='gap-2 flex flex-col'>
          <span>{t('settings.animationsDisabledDescription')}</span>
          <Button class='self-start' onClick={handleEnableAnimations}>
            {t('common.enable')}
          </Button>
        </div>
      ),
    });
  });
};
