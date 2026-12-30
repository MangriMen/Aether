import {
  createSignal,
  onFlush,
  onSettled,
  Show,
  type Component,
} from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

export type InstallAlone = {
  /** Whether it is worth offering; the error does not wait to hear it. */
  offered: Promise<boolean>;
  onClick: () => void;
};

/** The way round a needed mod that will not install: the content without any of them. */
const InstallAloneButton: Component<InstallAlone> = (props) => {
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

/** The same in a toast, which it closes. */
export const ToastInstallAloneButton: Component<{
  installAlone: InstallAlone;
  onClose: () => void;
}> = (props) => (
  <InstallAloneButton
    offered={props.installAlone.offered}
    onClick={() => {
      props.onClose();
      // A mutation holds the writes queued before it, the closing among them.
      onFlush(() => props.installAlone.onClick());
    }}
  />
);
