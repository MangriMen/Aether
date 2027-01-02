import type { DialogRootProps } from '@kobalte/core/dialog';

import { makePersisted } from '@solid-primitives/storage';
import IconMdiFullscreen from '~icons/mdi/fullscreen';
import IconMdiFullscreenExit from '~icons/mdi/fullscreen-exit';
import { createMemo, createSignal, type Component } from 'solid-js';

import type { SettingsTab } from '@/features/settings';

import { useSettingsSearchParams } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import {
  focusSelectedTab,
  SettingsTabsHeader,
  SettingsTabsProvider,
} from '@/shared/settings-layout';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { SettingsView } from './SettingsView';

const IS_SETTINGS_MODAL_FULLSCREEN_KEY = 'aether:settings-modal-fullscreen';

export type SettingsDialogProps = DialogRootProps;

export const SettingsDialog: Component<SettingsDialogProps> = (props) => {
  const { params, setParams } = useSettingsSearchParams();

  const [{ t }] = useTranslation();

  // Closing clears the tab from the URL before the dialog fades out: keep showing the last one.
  const tab = createMemo<SettingsTab | undefined>(
    (prev) => params().tab ?? prev,
  );

  const handleChangeTab = (tab: SettingsTab) => {
    setParams({ tab });
  };

  const [isFullScreen, setIsFullScreen] = makePersisted(createSignal(false), {
    name: IS_SETTINGS_MODAL_FULLSCREEN_KEY,
  });

  const toggleFullscreen = () => {
    setIsFullScreen((prev) => !prev);
  };

  return (
    <Dialog {...props}>
      <DialogContent
        onOpenAutoFocus={focusSelectedTab}
        // As large as a page, so it takes the page tone rather than the popover one.
        // With pt-5 the middle of the title row is level with the close button.
        class={cn(
          // The title and the tabs stay: only the pane of the chosen tab scrolls.
          // No transition: the dialog transitions all, and the new size would animate in jerks.
          'bg-background/hard p-0 pt-5 @container/tabs-root flex flex-col overflow-clip transition-none',
          {
            'modal-adaptive-bounds': !isFullScreen(),
            'top-[calc(50%+20px)] size-full max-h-[calc(100%-60px)] max-w-[calc(100%-16px)]':
              isFullScreen(),
          },
        )}
        actions={
          <IconButton
            size='sm'
            variant='ghost'
            class='
              opacity-70 transition-opacity
              hover:opacity-100
            '
            icon={isFullScreen() ? IconMdiFullscreenExit : IconMdiFullscreen}
            aria-label={
              isFullScreen()
                ? t('common.exitFullscreen')
                : t('common.fullscreen')
            }
            onClick={toggleFullscreen}
          />
        }
      >
        <SettingsTabsProvider>
          <SettingsTabsHeader class='pr-20 z-50 w-max'>
            <DialogTitle class='mt-0!'>{t('settings.title')}</DialogTitle>
          </SettingsTabsHeader>
          <SettingsView
            class='pl-3 grow'
            tab={tab()}
            onChangeTab={handleChangeTab}
          />
        </SettingsTabsProvider>
      </DialogContent>
    </Dialog>
  );
};
