import type { CommandApproval, PluginSettingsView } from '@/features/plugins';

import type { AllowedPathValue } from './pluginSettingsSchema';

/**
 * What of an entry the plugin does not get until the user agrees: all of it, or writing. Or that
 * it does not get a folder at all, as the way there goes through a link a plugin may have made.
 */
export type AccessMark = 'access' | 'write' | 'link';

type Folder = Pick<AllowedPathValue, 'hostPath' | 'pluginPath'>;

const isSameFolder = (left: Folder, right: Folder) =>
  left.hostPath === right.hostPath && left.pluginPath === right.pluginPath;

const isSameApproval = (left: CommandApproval, right: CommandApproval) =>
  left.commandSha256 === right.commandSha256 &&
  left.jar === right.jar &&
  left.jarSha256 === right.jarSha256 &&
  left.approvedAt === right.approvedAt &&
  left.jvmOptions.join('\n') === right.jvmOptions.join('\n');

export const getEntryMark = (
  unagreed: readonly string[],
  entry: string,
): AccessMark | undefined => (unagreed.includes(entry) ? 'access' : undefined);

export const getPathMark = (
  { unagreed, behindLinks }: PluginSettingsView,
  path: AllowedPathValue,
): AccessMark | undefined => {
  // A folder that was not read gives nothing, and says why itself.
  if (path.ignoredReason !== undefined) {
    return undefined;
  }

  if (behindLinks.some((other) => isSameFolder(other, path))) {
    return 'link';
  }

  const same = unagreed.allowedPaths.filter((other) =>
    isSameFolder(other, path),
  );

  if (same.some((other) => other.readOnly === path.readOnly)) {
    return 'access';
  }

  return path.readOnly && same.length > 0 ? 'write' : undefined;
};

export const getApprovalMark = (
  unagreed: readonly CommandApproval[],
  approval: CommandApproval,
): AccessMark | undefined =>
  unagreed.some((other) => isSameApproval(other, approval))
    ? 'access'
    : undefined;

/**
 * The entries of the saved settings the plugin gets none of, which the ones to edit leave out.
 * A folder it may read, with writing not allowed, is not one: it is listed to be read.
 */
export const getHiddenAccess = ({
  settings,
  unagreed,
}: PluginSettingsView) => ({
  allowedHosts: unagreed.allowedHosts.filter(
    (host) => !settings?.allowedHosts.includes(host),
  ),
  localHosts: unagreed.localHosts.filter(
    (host) => !settings?.localHosts.includes(host),
  ),
  allowedPaths: unagreed.allowedPaths.filter(
    (path) =>
      !settings?.allowedPaths.some((other) => isSameFolder(other, path)),
  ),
  commandApprovals: unagreed.commandApprovals.filter(
    (approval) =>
      !settings?.commandApprovals.some((other) =>
        isSameApproval(other, approval),
      ),
  ),
});

/** Whether anything on the screen is marked. */
export const hasUnagreedAccess = (
  { unagreed, agreedManifestHosts }: PluginSettingsView,
  manifestHosts: readonly string[],
) =>
  unagreed.allowedHosts.length > 0 ||
  unagreed.localHosts.length > 0 ||
  unagreed.allowedPaths.length > 0 ||
  unagreed.commandApprovals.length > 0 ||
  manifestHosts.some((host) => !agreedManifestHosts.includes(host));
