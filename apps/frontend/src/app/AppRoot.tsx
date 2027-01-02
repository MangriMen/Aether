import type { RouteSectionProps } from '@solidjs/router';

import { QueryClientProvider } from '@tanstack/solid-query';
import { Loading, type Component } from 'solid-js';

import {
  AppGlobals,
  exposeWindowMethods,
  ShowWindowGate,
  UiKitLabelsFromI18n,
  useBlockContextMenu,
  WorldMotionFromTheme,
} from '@/app/runtime';
import {
  AppLayout,
  AppTitleBar,
  DialogUrlBridge,
  MainLayout,
  PageTransitions,
  RootErrorBoundary,
  SidebarProvider,
} from '@/app/shell';
import { ColorModeProvider, ThemeProvider } from '@/features/appearance';
import { isCancelledError } from '@/features/errors';
import {
  RemovalQueueProvider,
  RunningInstancesProvider,
} from '@/features/instance';
import { CommandApprovalDialog } from '@/features/plugins';
import { DeveloperModeProvider } from '@/features/settings';
import { UpdateNotificationStyleProvider } from '@/features/update';
import { WindowStateProvider } from '@/platform/window';
import { GlobalDialogRenderer } from '@/shared/dialogs';
import { LOCALE_RESOURCES, LOCALES, I18nProvider } from '@/shared/i18n';
import { createQueryClient } from '@/shared/query';
import { Toaster } from '@/shared/ui-kit';

const queryClient = createQueryClient({ isExpected: isCancelledError });

export const AppRoot: Component<RouteSectionProps> = (props) => {
  exposeWindowMethods();
  useBlockContextMenu();

  return (
    // Above the error boundary: its fallback shows the window controls too.
    <WindowStateProvider>
      <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
        <RootErrorBoundary>
          <ColorModeProvider>
            <UiKitLabelsFromI18n>
              <ThemeProvider>
                <ShowWindowGate>
                  <QueryClientProvider client={queryClient}>
                    {/* Above the globals: the update toast is made by them and reads the running games. */}
                    <RunningInstancesProvider>
                      {/* Above the pages: a removal of several goes on while they change. */}
                      <RemovalQueueProvider>
                        {/* Above the globals: their update sync reads the notification style. */}
                        <UpdateNotificationStyleProvider>
                          <DeveloperModeProvider>
                            <AppGlobals>
                              <SidebarProvider>
                                {/* Above the pages and the dialogs: both draw cubes. */}
                                <WorldMotionFromTheme>
                                  <AppLayout titleBar={AppTitleBar}>
                                    {/* Last resort: the page and the sidebar have their own boundaries inside. The title bar stays outside, so the window can be moved and closed while the first data loads. */}
                                    <Loading>
                                      <MainLayout>{props.children}</MainLayout>
                                    </Loading>
                                    {/* Each dialog has its own boundary, inside the renderer. */}
                                    <GlobalDialogRenderer />
                                    <Loading>
                                      <CommandApprovalDialog />
                                    </Loading>
                                    <DialogUrlBridge />
                                    <PageTransitions />
                                  </AppLayout>
                                </WorldMotionFromTheme>
                              </SidebarProvider>
                              <Toaster />
                            </AppGlobals>
                          </DeveloperModeProvider>
                        </UpdateNotificationStyleProvider>
                      </RemovalQueueProvider>
                    </RunningInstancesProvider>
                  </QueryClientProvider>
                </ShowWindowGate>
              </ThemeProvider>
            </UiKitLabelsFromI18n>
          </ColorModeProvider>
        </RootErrorBoundary>
      </I18nProvider>
    </WindowStateProvider>
  );
};
