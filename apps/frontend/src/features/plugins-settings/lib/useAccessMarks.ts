import { createMemo, type Accessor } from 'solid-js';

import type { PluginSettingsView } from '@/features/plugins';

import type { AllowedPathValue } from '../model/pluginSettingsSchema';

import {
  getEntryMark,
  getHiddenAccess,
  getPathMark,
  type AccessMark,
} from '../model/unagreedAccess';

/** How the lists of the settings form mark what the user has not agreed to. */
export const useAccessMarks = (view: Accessor<PluginSettingsView>) => {
  const hidden = createMemo(() => getHiddenAccess(view()));

  const hostMark = (host: string) =>
    getEntryMark(view().unagreed.allowedHosts, host);
  const manifestHostMark = (host: string): AccessMark | undefined =>
    view().agreedManifestHosts.includes(host) ? undefined : 'access';
  const pathMark = (path: AllowedPathValue) =>
    getPathMark(view().unagreed.allowedPaths, path);

  return { hidden, hostMark, manifestHostMark, pathMark };
};
