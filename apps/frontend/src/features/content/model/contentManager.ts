import type { Accessor } from 'solid-js';

import type { Instance } from '@/features/instance';

import type { ContentContextActions } from './contentContext';
import type { ContentItem, ProviderId } from './contentItem';

/** What the install dialog needs: it lives outside the context of the page. */
export interface ContentManager extends Pick<
  ContentContextActions,
  'isInstalling' | 'isInstalled'
> {
  // Getters
  providerId: Accessor<ProviderId | undefined>;
  // Actions
  installContent: (item: ContentItem, instanceId?: Instance['id']) => void;
}
