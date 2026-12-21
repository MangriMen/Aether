import type { ComponentProps } from '@solidjs/web';

import { type Component, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type AppErrorBoundaryProps = ComponentProps<'div'> & {
  reset: () => void;
};

export const AppErrorBoundary: Component<AppErrorBoundaryProps> = (props) => {
  const others = omit(props, 'reset', 'class');

  const [{ t }] = useTranslation();

  return (
    <div
      class={cn(
        'gap-5 flex size-full flex-col items-center justify-center',
        props.class,
      )}
      {...others}
    >
      <h1 class='text-center whitespace-pre-line'>{t('common.appError')}</h1>
      <Button onClick={props.reset}>{t('common.reset')}</Button>
    </div>
  );
};
