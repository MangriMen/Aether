import type { Accessor } from 'solid-js';

import { useLocation, useSearchParams } from '@solidjs/router';
import { createMemo } from 'solid-js';

import { OPENED_IN_APP_STATE, useCloseUrlDialog } from '@/shared/dialogs';

import type { SettingsSearchParams } from '../model/settingsSearchParams';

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
  const closeUrlDialog = useCloseUrlDialog();

  const params = createMemo(() => decodeSettingsSearchParams(searchParams));

  // Opening is one history entry: a tab change stays in it, so one step back leaves the settings.
  const setParams = (next: SettingsSearchParams) => {
    setSearchParams(
      encodeSettingsSearchParams(next),
      next.modal !== undefined && searchParams.modal !== 'settings'
        ? { state: OPENED_IN_APP_STATE }
        : { replace: true, state: location.state },
    );
  };

  const open = (tab?: SettingsTab) => {
    setParams({ modal: 'settings', tab: tab ?? DEFAULT_SETTINGS_TAB });
  };

  const close = () => {
    const query = new URLSearchParams(location.search);
    query.delete('modal');
    query.delete('tab');
    const search = query.size ? `?${query.toString()}` : '';

    closeUrlDialog(`${location.pathname}${search}${location.hash}`);
  };

  return { params, setParams, open, close };
};
