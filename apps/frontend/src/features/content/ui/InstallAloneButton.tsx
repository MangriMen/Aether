import type { Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

/** The way round a needed mod that will not install: the content without any of them. */
export const InstallAloneButton: Component<{ onClick: () => void }> = (
  props,
) => {
  const [{ t }] = useTranslation();

  return (
    <Button size='sm' variant='secondary' onClick={() => props.onClick()}>
      {t('content.dependencies.installAlone')}
    </Button>
  );
};
