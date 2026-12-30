import { createSignal, onCleanup, onSettled, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

export type InheritanceNoteProps = {
  isInheritance?: boolean;
};

/** Says that a value comes from the default settings. Keeps its line while it has nothing to say. */
export const InheritanceNote: Component<InheritanceNoteProps> = (props) => {
  const [{ t }] = useTranslation();

  // The settings values arrive right after mount; without waiting a frame the note
  // would fade in every time the form opens.
  const [isReady, setIsReady] = createSignal(false);

  let timerId: number | undefined;

  onSettled(() => {
    timerId = requestAnimationFrame(() => {
      setIsReady(true);
    });
  });

  onCleanup(() => {
    if (timerId !== undefined) {
      cancelAnimationFrame(timerId);
    }
  });

  return (
    <span
      class={cn('invisible opacity-0', {
        'duration-small transition-opacity': isReady(),
        'visible opacity-100': props.isInheritance,
      })}
    >
      {t('settings.usedFromDefaultSettings')}
    </span>
  );
};
