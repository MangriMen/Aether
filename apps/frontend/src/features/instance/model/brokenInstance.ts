import type { BrokenInstanceDto } from '@/platform/bindings/instance';
import type { TFunction } from '@/shared/i18n';

import { getCauseText } from '@/features/errors';

import type { Instance } from './instance';

/** An instance the launcher stores but cannot read. */
export type BrokenInstance = BrokenInstanceDto;

export type BrokenInstanceReason = BrokenInstance['reason'];

export const isBrokenItem = (
  item: Instance | BrokenInstance,
): item is BrokenInstance => 'reason' in item;

/** What happened to the instance, for the player: no file names, no words of a developer. */
export const getBrokenMessage = (
  reason: BrokenInstanceReason,
  t: TFunction,
): string => {
  // The only causes that say the settings may be fine and only out of reach.
  if (
    reason.code === 'UNREADABLE_FILE' &&
    reason.payload.cause.type === 'io' &&
    ['permission_denied', 'resource_busy'].includes(reason.payload.cause.kind)
  ) {
    return t('instance.broken.noAccess') ?? 'instance.broken.noAccess';
  }

  const key = `instance.broken.messages.${reason.code}` as const;
  const args = 'payload' in reason ? reason.payload : undefined;

  return t(key, args as Record<string, string>) ?? key;
};

/** The technical cause, for the details: what a bug report needs, to be copied whole. */
export const getBrokenDetailsText = (
  instance: BrokenInstance,
  t: TFunction,
): string => {
  const { reason } = instance;
  const raw =
    reason.code === 'UNREADABLE_FILE' && reason.payload.cause.type === 'unknown'
      ? reason.payload.cause.details
      : undefined;

  return [
    getBrokenReasonText(reason, t),
    raw,
    `${t('instance.broken.id')}: ${instance.id}`,
    `${t('instance.broken.folder')}: ${instance.dir ?? t('instance.broken.noFolder')}`,
  ]
    .filter(Boolean)
    .join('\n');
};

/** Why an instance cannot be read, with the terms the launcher stores it in. */
export const getBrokenReasonText = (
  reason: BrokenInstanceReason,
  t: TFunction,
): string => {
  const key = `instance.broken.reasons.${reason.code}` as const;

  // The cause is a category of its own, translated apart from the reason.
  if (reason.code === 'UNREADABLE_FILE') {
    const text = t(key) ?? key;
    const causeText = getCauseText(reason.payload.cause, t);

    return causeText ? `${text}: ${causeText}` : text;
  }

  const args = 'payload' in reason ? reason.payload : undefined;

  return t(key, args) ?? key;
};
