import type { ComponentProps } from '@solidjs/web';

import { Show, type Component, omit } from 'solid-js';

import {
  describeError,
  ErrorDetails,
  getErrorDetails,
  isInternalError,
} from '@/features/errors';
import { reloadApp } from '@/platform/window';
import { createCopyFeedback } from '@/shared/clipboard';
import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type AppCrashScreenProps = ComponentProps<'div'> & {
  /** What was thrown, of any shape. */
  cause: unknown;
};

export const AppCrashScreen: Component<AppCrashScreenProps> = (props) => {
  const [{ t }] = useTranslation();
  const others = omit(props, 'cause', 'class');

  const { copied, copy } = createCopyFeedback();

  const error = () => describeError(props.cause, t);

  return (
    <div
      class={cn(
        `
          gap-8 px-8 pb-8 flex grow flex-col items-center justify-center
          overflow-hidden
        `,
        props.class,
      )}
      {...others}
    >
      <div class='gap-2 flex flex-col items-center justify-center text-center'>
        <h1 class='text-4xl font-bold text-destructive-soft-foreground'>
          {t('appCrash.title')}
        </h1>

        <div class='gap-0.5 flex flex-col items-center'>
          <p class='text-xl'>{t('appCrash.description')}</p>
          <p class='text-lg text-muted-foreground'>
            {t('appCrash.hint')} <b>{t('appCrash.hintEmphasis')}</b>.
          </p>
        </div>

        <Button class='mt-2' onClick={reloadApp}>
          {t('appCrash.reload')}
        </Button>
      </div>

      <Show when={error()}>
        {(message) => (
          <div
            class='
              min-w-96 gap-1 rounded-md border-destructive/20 bg-destructive/15
              p-4 flex max-h-max max-w-(--breakpoint-2xl) grow flex-col
              overflow-hidden border
            '
          >
            <button
              class={cn(
                `
                  rounded-sm bg-destructive px-3 py-1 text-xs font-medium
                  text-destructive-foreground
                  hover:bg-destructive/solid-hover
                  focus-visible:-outline-offset-4
                  focus-visible:outline-current
                  transition-colors
                `,
                {
                  'bg-success text-success-foreground hover:bg-success/solid-hover':
                    copied(),
                },
              )}
              onClick={() => void copy(message())}
            >
              <Show when={copied()} fallback={t('appCrash.copyError')}>
                {t('appCrash.copied')}
              </Show>
            </button>
            <p
              class='
                font-mono text-sm/relaxed text-destructive-foreground
                overflow-y-auto break-all
              '
            >
              {message()}
            </p>
            <Show when={getErrorDetails(props.cause)}>
              {(details) => (
                <ErrorDetails
                  details={details()}
                  defaultOpen={isInternalError(props.cause)}
                />
              )}
            </Show>
          </div>
        )}
      </Show>
    </div>
  );
};
