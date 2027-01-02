import type { DialogRootProps } from '@kobalte/core/dialog';
import type { Component, ParentComponent } from 'solid-js';

import { useQueryClient } from '@tanstack/solid-query';
import { Match, onSettled, Switch, omit } from 'solid-js';

import type { Instance } from '@/features/instance';

import { settingsCache } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import {
  focusSelectedTab,
  SettingsTabsProvider,
} from '@/shared/settings-layout';
import { Dialog, DialogContent, LoadError } from '@/shared/ui-kit';

import { useShownInstance } from '../lib/useShownInstance';
import { InstanceSettingsDialogBody } from './InstanceSettingsDialogBody';
import { InstanceSettingsDialogHeader } from './InstanceSettingsDialogHeader';

// The settings body is h-98 under a 32px header and 8px gap, and the dialog content has no side
// padding, so a state shown instead of the settings takes the same total height (h-108) and brings
// the padding.
const StatePlaceholder: ParentComponent = (props) => (
  <div class='h-108 px-6 flex grow items-center justify-center'>
    {props.children}
  </div>
);

export type InstanceSettingsDialogProps = DialogRootProps & {
  instanceId?: Instance['id'];
  /** The instance on screen has been deleted. */
  onRemoved?: () => void;
};

export const InstanceSettingsDialog: Component<InstanceSettingsDialogProps> = (
  props,
) => {
  const others = omit(props, 'instanceId', 'onRemoved');

  const [{ t }] = useTranslation();

  const queryClient = useQueryClient();

  const instance = useShownInstance(
    () => props.instanceId || undefined,
    () => props.onRemoved?.(),
  );

  onSettled(() => {
    void settingsCache.prefetch.maxRam(queryClient);
  });

  return (
    <Dialog {...others}>
      {/* As large as a page, so it takes the page tone rather than the popover one. The title
          and the tabs stay: only the pane of the chosen tab scrolls. With pt-5 the middle of the
          title row is level with the close button. */}
      <DialogContent
        onOpenAutoFocus={focusSelectedTab}
        class='
          bg-background/hard w-225 p-0 pt-5 flex max-w-[calc(100%-80px)] flex-col
          overflow-clip
        '
      >
        <Switch
          fallback={
            <StatePlaceholder>
              <span>{t('instance.instanceNotFound')}</span>
            </StatePlaceholder>
          }
        >
          <Match when={instance.data()}>
            {(instance) => (
              <SettingsTabsProvider>
                {/* Room for the close button. */}
                <InstanceSettingsDialogHeader
                  class='pr-16'
                  instance={instance()}
                />
                <InstanceSettingsDialogBody
                  class='pl-3'
                  instance={instance()}
                />
              </SettingsTabsProvider>
            )}
          </Match>
          <Match when={instance.isLoading() || instance.isFetching()}>
            <StatePlaceholder>
              <span>{t('common.loading')}</span>
            </StatePlaceholder>
          </Match>
          <Match when={instance.isFailed()}>
            <StatePlaceholder>
              <LoadError onRetry={instance.refetch} />
            </StatePlaceholder>
          </Match>
        </Switch>
      </DialogContent>
    </Dialog>
  );
};
