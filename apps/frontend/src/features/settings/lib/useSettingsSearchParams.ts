import type { Accessor } from 'solid-js';

import { useLocation, useSearchParams } from '@solidjs/router';
import { createMemo } from 'solid-js';

import { useModalDialogUrl } from '@/shared/dialogs';

import {
  SETTINGS_MODAL,
  type SettingsSearchParams,
} from '../model/settingsSearchParams';
import {
  decodeSettingsSearchParams,
  encodeSettingsSearchParams,
} from '../model/settingsSearchParamsCodec';
import { DEFAULT_SETTINGS_TAB, type SettingsTab } from '../model/settingsTabs';

export const useSettingsSearchParams = (): {
  params: Accessor<SettingsSearchParams>;
  setParams: (params: SettingsSearchParams) => void;
  open: (tab?: SettingsTab) => void;
  close: () => void;
} => {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const { open: openModal, close } = useModalDialogUrl(SETTINGS_MODAL);

  const params = createMemo(() => decodeSettingsSearchParams(searchParams));

  const setParams = (next: SettingsSearchParams) => {
    const encoded = encodeSettingsSearchParams(next);

    if (next.modal === undefined) {
      setSearchParams(encoded, { replace: true, state: location.state });
    } else {
      openModal(encoded);
    }
  };

  const open = (tab?: SettingsTab) => {
    setParams({ modal: SETTINGS_MODAL, tab: tab ?? DEFAULT_SETTINGS_TAB });
  };

  return { params, setParams, open, close };
};
