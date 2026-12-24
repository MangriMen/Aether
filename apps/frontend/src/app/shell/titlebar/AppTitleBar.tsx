import { createMemo, Show, type Component } from 'solid-js';

import { ProgressMenuButton, ProgressPopover } from '@/features/events';
import {
  UpdateBanner,
  UpdateNotificationStyle,
  useUpdateNotificationStyle,
} from '@/features/update';

import { BackForwardButtons } from './BackForwardButtons';
import { BaseTitleBar, type BaseTitleBarProps } from './BaseTitleBar';

export type AppTitleBarProps = BaseTitleBarProps;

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
        <Show when={isUpdateBannerEnabled()}>
          <UpdateBanner class='pointer-events-auto' />
        </Show>
      </div>
      <ProgressMenuButton class='self-end' popoverComponent={ProgressPopover} />
    </BaseTitleBar>
  );
};
