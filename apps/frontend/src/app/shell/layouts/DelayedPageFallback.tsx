import { useLocation } from '@solidjs/router';
import IconMdiLoading from '~icons/mdi/loading';
import { createSignal, onSettled, Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';

// A short wait shows nothing: a spinner that flashes for a frame reads as a glitch.
export const PAGE_FALLBACK_DELAY_MS = 200;

export const DelayedPageFallback: Component = () => {
  const [{ t }] = useTranslation();
  const location = useLocation();
  const [isShown, setIsShown] = createSignal(false);

  onSettled(() => {
    const timer = setTimeout(() => {
      setIsShown(true);

      if (import.meta.env.DEV) {
        // oxlint-disable-next-line no-console
        console.warn(
          `[page boundary] ${location.pathname} waited over ${PAGE_FALLBACK_DELAY_MS} ms on pending data`,
        );
      }
    }, PAGE_FALLBACK_DELAY_MS);

    return () => clearTimeout(timer);
  });

  return (
    <Show when={isShown()}>
      <div
        role='status'
        aria-label={t('common.loading')}
        class='flex size-full items-center justify-center'
      >
        <IconMdiLoading class='animate-spin text-3xl text-muted-foreground' />
      </div>
    </Show>
  );
};
