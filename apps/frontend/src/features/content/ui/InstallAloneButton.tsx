import { createSignal, onSettled, Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

export type InstallAlone = {
  /** Whether it is worth offering; the error does not wait to hear it. */
  offered: Promise<boolean>;
  onClick: () => void;
};

/** The way round a needed mod that will not install: the content without any of them. */
export const InstallAloneButton: Component<InstallAlone> = (props) => {
  const [{ t }] = useTranslation();
  const [isOffered, setIsOffered] = createSignal(false);

  onSettled(() => {
    void props.offered.then(setIsOffered);
  });

  return (
    <Show when={isOffered()}>
      <Button size='sm' variant='secondary' onClick={() => props.onClick()}>
        {t('content.dependencies.installAlone')}
      </Button>
    </Show>
  );
};
