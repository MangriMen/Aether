import { useLocation, useNavigate } from '@solidjs/router';

// Marks the history entry of a dialog opened from inside the app, so closing it can step back to the
// page under it. An entry without the mark (a deeplink) has nothing to step back to. Whatever
// replaces the URL of an open dialog has to pass the entry's state on, or the mark is lost.
export const OPENED_IN_APP_STATE = { openedInApp: true };

// The ids of the dialogs the URL opens and closes: navigation leaves them to their bridges.
export const URL_DIALOG_IDS = {
  settings: 'global-settings',
  instanceSettings: 'instance-settings',
} as const;

export const isUrlDialogId = (id: string) =>
  Object.values<string>(URL_DIALOG_IDS).includes(id);

// A step back made to close a dialog that is closed already: it must not close another one.
let isSteppingBack = false;

export const takeUrlDialogStepBack = () => {
  const value = isSteppingBack;
  isSteppingBack = false;

  return value;
};

export const useCloseUrlDialog = () => {
  const location = useLocation();
  const navigate = useNavigate();

  return (underlyingPath: string) => {
    if ((location.state as typeof OPENED_IN_APP_STATE | null)?.openedInApp) {
      isSteppingBack = true;
      navigate(-1);
    } else {
      navigate(underlyingPath, { replace: true });
    }
  };
};
