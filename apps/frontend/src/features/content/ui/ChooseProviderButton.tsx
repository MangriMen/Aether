import type { Component } from 'solid-js';

import type { ButtonProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

/** For an install that stopped with no provider chosen for a platform. */
export const ChooseProviderButton: Component<{
  variant?: ButtonProps['variant'];
  onClick: () => void;
}> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <Button size='sm' variant={props.variant} onClick={() => props.onClick()}>
      {t('settings.contentProviders.choose')}
    </Button>
  );
};
