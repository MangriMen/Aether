import type { ComponentProps } from '@solidjs/web';

import { useNavigate } from '@solidjs/router';
import IconMdiArrowLeft from '~icons/mdi/arrow-left';
import IconMdiArrowRight from '~icons/mdi/arrow-right';
import { type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, dismissTopDialog, IconButton } from '@/shared/ui-kit';

export type BackForwardButtonsProps = ComponentProps<'div'>;

export const BackForwardButtons: Component<BackForwardButtonsProps> = (
  props,
) => {
  const navigate = useNavigate();

  const [{ t }] = useTranslation();

  // With a dialog on top, Back closes it, also where there is no page to go back to.
  const handleGoBack = () => {
    if (!dismissTopDialog()) {
      navigate(-1);
    }
  };

  const handleGoForward = () => navigate(1);

  return (
    <div class='gap-2 flex' {...props}>
      <CombinedTooltip
        label={t('navigation.goBack')}
        as={IconButton}
        size='sm'
        variant='ghost'
        icon={IconMdiArrowLeft}
        onClick={handleGoBack}
      />
      <CombinedTooltip
        label={t('navigation.goForward')}
        as={IconButton}
        size='sm'
        variant='ghost'
        icon={IconMdiArrowRight}
        onClick={handleGoForward}
      />
    </div>
  );
};
