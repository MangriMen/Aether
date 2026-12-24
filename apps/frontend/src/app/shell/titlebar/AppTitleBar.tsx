import { createMemo, Errored, Show, type Component } from 'solid-js';

import { ProgressMenuButton, ProgressPopover } from '@/features/events';
import {
  UpdateBanner,
  UpdateNotificationStyle,
  useUpdateNotificationStyle,
} from '@/features/update';
import { logError } from '@/shared/log';

import { BackForwardButtons } from './BackForwardButtons';
import { BaseTitleBar, type BaseTitleBarProps } from './BaseTitleBar';

export type AppTitleBarProps = BaseTitleBarProps;

const logAndHide = (error: () => unknown) => {
  logError(error());
  return null;
};

export const AppTitleBar: Component<AppTitleBarProps> = (props) => {
  const [updateNotificationStyle] = useUpdateNotificationStyle();

  const isUpdateBannerEnabled = createMemo(
    () => updateNotificationStyle() === UpdateNotificationStyle.Banner,
  );

  return (
    <BaseTitleBar {...props}>
      <div class='min-w-39 pl-2'>
        <div class='max-w-15 min-w-15 flex justify-center'>
          <BackForwardButtons />
        </div>
      </div>
      <div class='pointer-events-none flex grow justify-center'>
        {/* A boundary each: a failed one leaves the rest of the app in place. */}
        <Errored fallback={logAndHide}>
          <Show when={isUpdateBannerEnabled()}>
            <UpdateBanner class='pointer-events-auto' />
          </Show>
        </Errored>
      </div>
      <Errored fallback={logAndHide}>
        <ProgressMenuButton
          class='self-end'
          popoverComponent={ProgressPopover}
        />
      </Errored>
    </BaseTitleBar>
  );
};
