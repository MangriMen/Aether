import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import IconMdiClose from '~icons/mdi/close';
import IconMdiMinimize from '~icons/mdi/minus';
import IconMdiSquareRounded from '~icons/mdi/square-rounded';
import IconMdiSquareRoundedOutline from '~icons/mdi/square-rounded-outline';
import { Show, splitProps } from 'solid-js';

import { toggleMaximize, useIsWindowMaximized } from '@/platform/window';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { cn } from '@/shared/utils';

import { TitleBarButton } from './TitleBarButton';

export type WindowControlsProps = ComponentProps<'div'>;

const iconClass = 'pointer-events-none fill-current text-sm';

export const WindowControls: Component<WindowControlsProps> = (props) => {
  const [{ t }] = useTranslation();
  const [local, others] = splitProps(props, ['class']);
  const isMaximized = useIsWindowMaximized();

  const appWindow = getCurrentWebviewWindow();

  const handleMinimize = () => {
    appWindow.minimize().catch((err: unknown) => {
      logError('Failed to minimize the window:', err);
    });
  };

  const handleClose = () => {
    appWindow.close().catch((err: unknown) => {
      logError('Failed to close the window:', err);
    });
  };

  return (
    <div
      class={cn('text-muted-foreground flex h-full', local.class)}
      data-ignore-outside-click
      {...others}
    >
      <TitleBarButton
        title={t('common.minimize')}
        onClick={handleMinimize}
        data-ignore-outside-click
      >
        <IconMdiMinimize class={iconClass} />
      </TitleBarButton>
      <TitleBarButton
        title={t('common.maximize')}
        onClick={toggleMaximize}
        data-ignore-outside-click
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
        title={t('common.close')}
        onClick={handleClose}
        data-ignore-outside-click
      >
        <IconMdiClose class={iconClass} />
      </TitleBarButton>
    </div>
  );
};
