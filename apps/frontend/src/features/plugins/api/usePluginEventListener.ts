import { useQueryClient } from '@tanstack/solid-query';
import { getCurrentWindow, UserAttentionType } from '@tauri-apps/api/window';

import { pluginsEvents, useEventListener } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { logDebug, logError } from '@/shared/log';

import { getPluginLabel } from '../model/plugin';
import {
  closeCommandNotAnswered,
  showCommandNotAnswered,
} from '../ui/showCommandNotAnswered';
import { pluginsCache } from './pluginsCache';

export const usePluginEventListener = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  // The backend loads plugins on its own at startup, possibly before this listener exists.
  void pluginsCache.invalidate.all(queryClient);
  // A question may already wait: the backend runs plugins before this listener exists.
  void pluginsCache.invalidate.commandApprovals(queryClient);

  useEventListener(pluginsEvents.pluginEventDto, (e) => {
    logDebug('[EVENT][DEBUG]', e);

    switch (e.payload.type) {
      case 'sync':
        void pluginsCache.invalidate.all(queryClient);
        break;
      case 'edit':
        void pluginsCache.invalidate.full(queryClient, e.payload.pluginId);
        break;
      case 'command_approval_requested':
        // The window may be behind another or minimised, and the plugin waits for the answer.
        getCurrentWindow()
          .requestUserAttention(UserAttentionType.Informational)
          .catch((err) => logError('requestUserAttention failed', err));
        closeCommandNotAnswered(e.payload.pluginId);
        void pluginsCache.invalidate.commandApprovals(queryClient);
        break;
      case 'command_approval_resolved':
        // Only a question nobody answered is news: the user caused the other endings.
        if (e.payload.outcome === 'timed_out') {
          const id = e.payload.pluginId;
          // The dialog that asked is still up and holds the plugin in the cache.
          const plugin = getPluginLabel(
            id,
            pluginsCache.getData.detail(queryClient, id)?.manifest.metadata
              .name,
          );
          showCommandNotAnswered(id, {
            title: () =>
              t('plugin.commandApproval.notAnsweredTitle', { plugin }),
            description: () => t('plugin.commandApproval.notAnswered'),
          });
        }

        void pluginsCache.invalidate.commandApprovals(queryClient);
        break;
    }
  });
};
