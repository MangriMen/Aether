import type { Accessor } from 'solid-js';

import type { ContentContextActions } from './contentContext';
import type { ProviderId } from './contentItem';

/** What the install dialog needs: it lives outside the context of the page. */
export interface ContentManager extends Pick<
  ContentContextActions,
  'installContent' | 'isInstalling' | 'isInstalled'
> {
  providerId: Accessor<ProviderId | undefined>;
  /** With one version asked for: whether another one is there instead. */
  hasOtherVersion?: (contentId: string, instanceId: string) => boolean;
}
