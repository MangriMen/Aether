import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconMdiClose from '~icons/mdi/close';
import IconMdiMinimize from '~icons/mdi/minus';
import IconMdiSquareRounded from '~icons/mdi/square-rounded';
import IconMdiSquareRoundedOutline from '~icons/mdi/square-rounded-outline';
import { Show, omit } from 'solid-js';

import type { IconButtonProps } from '@/shared/ui-kit';

import { showError } from '@/features/errors';
import {
  closeWindow,
  minimizeWindow,
  toggleMaximize,
  useIsWindowMaximized,
} from '@/platform/window';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type WindowControlsProps = ComponentProps<'div'>;

const iconClass = 'pointer-events-none fill-current text-sm';

const TitleBarButton: Component<
  PolymorphicProps<'button', IconButtonProps> & { label: string | undefined }
> = (props) => {
  const others = omit(props, 'class', 'label');

  return (
    <CombinedTooltip
      label={props.label}
      as={IconButton}
      class={cn(
        `
          size-10
          hover:text-primary-foreground
          min-w-max
        `,
        props.class,
      )}
      variant='ghost'
      {...others}
    />
  );
};

export const WindowControls: Component<WindowControlsProps> = (props) => {
  const [{ t }] = useTranslation();
  const others = omit(props, 'class');
  const isMaximized = useIsWindowMaximized();

  const handleMinimize = () => {
    minimizeWindow().catch((err: unknown) => {
      logError('Failed to minimize the window:', err);
    });
  };

  const handleToggleMaximize = () => {
    toggleMaximize().catch((err: unknown) => {
      logError('Failed to maximize or restore the window:', err);
    });
  };

  const handleClose = () => {
    closeWindow().catch((err: unknown) => {
      logError('Failed to close the window:', err);
      showError({ title: t('events.closeLauncherError'), err, t });
    });
  };

  return (
    <div
      class={cn('text-muted-foreground flex h-full', props.class)}
      {...others}
    >
      <TitleBarButton label={t('common.minimize')} onClick={handleMinimize}>
        <IconMdiMinimize class={iconClass} />
      </TitleBarButton>
      <TitleBarButton
        label={t('common.maximize')}
        onClick={handleToggleMaximize}
      >
        <Show
          when={isMaximized()}
          fallback={<IconMdiSquareRoundedOutline class={iconClass} />}
        >
          <IconMdiSquareRounded class={iconClass} />
        </Show>
      </TitleBarButton>
      <TitleBarButton
        class='enabled:hover:bg-destructive/75'
        label={t('common.close')}
        onClick={handleClose}
      >
        <IconMdiClose class={iconClass} />
      </TitleBarButton>
    </div>
  );
};
