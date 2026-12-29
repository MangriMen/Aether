import { createMemo, Errored, Show, type Component } from 'solid-js';

import { ProgressMenuButton } from '@/features/progress';
import {
  UpdateBanner,
  UpdateNotificationStyle,
  useUpdateNotificationStyle,
} from '@/features/update';
import { logError } from '@/shared/log';

import { SidebarToggle } from '../sidebar/SidebarToggle';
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
      {/* The padding puts the toggle over the middle of the collapsed sidebar. */}
      {/* A drag region is the element itself only: each gap around the buttons needs its own. */}
      <div
        class='min-w-39 gap-2 pl-6 flex h-full items-center'
        data-tauri-drag-region
      >
        <SidebarToggle />
        <BackForwardButtons data-tauri-drag-region />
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
        <ProgressMenuButton class='self-end' />
      </Errored>
    </BaseTitleBar>
  );
};
