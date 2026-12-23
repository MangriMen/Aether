import { useLocation, useNavigate } from '@solidjs/router';

// Marks the history entry of a dialog opened from inside the app, so closing it can step back to the
// page under it. An entry without the mark (a deeplink) has nothing to step back to. Whatever
// replaces the URL of an open dialog has to pass the entry's state on, or the mark is lost.
export const OPENED_IN_APP_STATE = { openedInApp: true };

export const useCloseUrlDialog = () => {
  const location = useLocation();
  const navigate = useNavigate();

  return (underlyingPath: string) => {
    if ((location.state as typeof OPENED_IN_APP_STATE | null)?.openedInApp) {
      navigate(-1);
    } else {
      navigate(underlyingPath, { replace: true });
    }
  };
};
