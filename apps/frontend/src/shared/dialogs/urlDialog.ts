import {
  type SearchParams,
  useLocation,
  useNavigate,
  useSearchParams,
} from '@solidjs/router';

// Marks the history entry of a dialog opened from inside the app, so closing it can step back to the
// page under it. An entry without the mark (a deeplink) has nothing to step back to. Whatever
// replaces the URL of an open dialog has to pass the entry's state on, or the mark is lost.
export const OPENED_IN_APP_STATE = { openedInApp: true };

// A step the app makes itself, to close a dialog that is closed already or to pass entries of a
// deleted instance: it must not close another one.
let isSteppingBack = false;

export const takeUrlDialogStepBack = () => {
  const value = isSteppingBack;
  isSteppingBack = false;

  return value;
};

/** Goes `delta` entries through the history without the dialog on top taking the step. */
export const useHistoryStep = () => {
  const navigate = useNavigate();

  return (delta: number) => {
    isSteppingBack = true;
    navigate(delta);
  };
};

export const useCloseUrlDialog = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const step = useHistoryStep();

  return (underlyingPath: string) => {
    if ((location.state as typeof OPENED_IN_APP_STATE | null)?.openedInApp) {
      step(-1);
    } else {
      navigate(underlyingPath, { replace: true });
    }
  };
};

/**
 * The URL of a dialog opened by `?modal=`. Opening is one history entry: whatever changes while the
 * dialog is open stays in it, so one step back closes the dialog.
 */
export const useModalDialogUrl = (modal: string) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const closeUrlDialog = useCloseUrlDialog();

  /** `params` are the dialog's own, `tab` being the one closing takes away with `modal`. */
  const open = (params: SearchParams = {}) => {
    setSearchParams(
      { ...params, modal },
      searchParams.modal === modal
        ? { replace: true, state: location.state }
        : { state: OPENED_IN_APP_STATE },
    );
  };

  const close = () => {
    // A late call, after an `await`, must not take the page or another dialog away.
    if (searchParams.modal !== modal) {
      return;
    }

    const query = new URLSearchParams(location.search);
    query.delete('modal');
    query.delete('tab');
    const search = query.size ? `?${query.toString()}` : '';

    closeUrlDialog(`${location.pathname}${search}${location.hash}`);
  };

  return { open, close };
};
