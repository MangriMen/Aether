import { useLocation } from '@solidjs/router';
import IconMdiLoading from '~icons/mdi/loading';
import { createEffect, Show, untrack, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { createDelayedFlag } from '@/shared/utils';

// A short wait shows nothing: a spinner that flashes for a frame reads as a glitch.
export const PAGE_FALLBACK_DELAY_MS = 200;

export const DelayedPageFallback: Component = () => {
  const [{ t }] = useTranslation();
  const location = useLocation();
  const isShown = createDelayedFlag(() => true, PAGE_FALLBACK_DELAY_MS);

  if (import.meta.env.DEV) {
    createEffect(isShown, (shown) => {
      if (shown) {
        // Read once, as the wait is reported.
        const pathname = untrack(() => location.pathname);

        // oxlint-disable-next-line no-console
        console.warn(
          `[page boundary] ${pathname} waited over ${PAGE_FALLBACK_DELAY_MS} ms on pending data`,
        );
      }
    });
  }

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
