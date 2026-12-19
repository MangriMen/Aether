import { createRoot, runWithOwner, type Owner } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button, closeToast, showToast } from '@/shared/ui-kit';

/**
 * @param owner - What the toast lives under, for the contexts it reads. Give the owner of the
 *   caller's hook, not of an effect: a root made under an effect goes when the effect reruns.
 */
export const showPrefersReducedMotionInfo = (
  onEnableAnimations: () => void,
  owner: Owner | null = null,
) => {
  runWithOwner(owner, () =>
    createRoot((dispose) => {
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
    }),
  );
};
