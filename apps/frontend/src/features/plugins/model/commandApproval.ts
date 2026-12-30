import type {
  CommandAnswerDto,
  PendingCommandApprovalDto,
} from '@/platform/bindings/plugin';
import type { TFunction } from '@/shared/i18n';

import { formatBytes } from '@/shared/format';

export type CommandAnswer = CommandAnswerDto;
export type PendingCommandApproval = PendingCommandApprovalDto;

/** What the command runs, as far as it can be told. */
export const getProgram = (
  { jar, target }: PendingCommandApproval,
  t: TFunction,
) => {
  if (!jar) {
    return target ?? t('plugin.commandApproval.unknownProgram');
  }

  return jar.pluginPath;
};

/** Without a jar the core has read no file: the line is the plugin's own words. */
export const isUnverifiedProgram = ({ jar, target }: PendingCommandApproval) =>
  !jar && target !== null;

/** The size is in the label, where a long path cannot scroll it out of sight. */
export const getProgramLabel = (
  approval: PendingCommandApproval,
  t: TFunction,
  locale: string,
) => {
  const label = t(
    isUnverifiedProgram(approval)
      ? 'plugin.commandApproval.programUnverified'
      : 'plugin.commandApproval.program',
  );
  const size = approval.jar?.size;

  return size ? `${label} · ${formatBytes(size, locale)}` : label;
};

export const formatMinutesSeconds = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Whole seconds until `expiresAt`, never below zero; zero when the date does not parse. */
export const secondsLeft = (expiresAt: string, now: number): number => {
  const expires = Date.parse(expiresAt);

  return Number.isNaN(expires)
    ? 0
    : Math.max(0, Math.ceil((expires - now) / 1000));
};

/** The questions oldest first, which is the order they are answered in. */
export const byExpiry = <T extends { expiresAt: string }>(
  approvals: readonly T[],
): T[] =>
  [...approvals].sort(
    (a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt),
  );
