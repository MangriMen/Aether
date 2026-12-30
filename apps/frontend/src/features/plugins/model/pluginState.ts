import type {
  PluginDtoState,
  PluginStateReasonDto,
} from '@/platform/bindings/plugin';
import type { TFunction } from '@/shared/i18n';

import {
  getReasonDetails,
  getTranslatedLoadFailure,
  getTranslatedManifestError,
} from '@/features/errors';

export type PluginState = PluginDtoState;

export const isPluginDisabled = (state: PluginState) =>
  state === 'not_loaded' || state === 'failed' || state === 'incompatible';

export const isPluginLoading = (state: PluginState) =>
  state === 'loading' || state === 'unloading';

export const isPluginEnabled = (state: PluginState) => state === 'loaded';

/** Why the core refused to run the plugin, in the user's language. */
export const getTranslatedStateReason = (
  reason: PluginStateReasonDto | null | undefined,
  t: TFunction,
): string => {
  if (!reason) {
    return t('plugin.stateReasonUnknown') ?? '';
  }

  switch (reason.code) {
    case 'INCOMPATIBLE_API_VERSION':
      return (
        t('plugin.stateReason.INCOMPATIBLE_API_VERSION', reason.payload) ??
        reason.code
      );
    case 'INVALID_MANIFEST':
      return `${t('plugin.stateReason.INVALID_MANIFEST')}: ${getTranslatedManifestError(reason.payload.error, t)}`;
    case 'LOAD_FAILED':
      return `${t('plugin.stateReason.LOAD_FAILED')}: ${getTranslatedLoadFailure(reason.payload.reason, t)}`;
    case 'PERMISSIONS_NOT_CONFIRMED':
      return t('plugin.stateReason.PERMISSIONS_NOT_CONFIRMED') ?? reason.code;
  }
};

/** The raw text of the failure behind a reason, if nobody could categorize it. Only `ErrorDetails` may show it. */
export const getStateReasonDetails = (
  reason: PluginStateReasonDto | null | undefined,
): string | undefined => {
  switch (reason?.code) {
    case 'LOAD_FAILED':
      return getReasonDetails(reason.payload.reason);
    case 'INVALID_MANIFEST':
      return getReasonDetails(reason.payload.error);
    default:
      return undefined;
  }
};

/** Short label for a plugin the core refused to run; `undefined` for any other state. */
export const getTranslatedStateLabel = (
  state: PluginState,
  t: TFunction,
): string | undefined => {
  switch (state) {
    case 'incompatible':
      return t('plugin.stateIncompatible');
    case 'failed':
      return t('plugin.stateFailed');
    default:
      return undefined;
  }
};
