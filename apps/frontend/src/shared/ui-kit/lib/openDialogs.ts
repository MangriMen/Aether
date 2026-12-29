export type OpenDialog = {
  /** The URL opens and closes it, so a step back in history closes it on its own. */
  urlBound: boolean;
  dismiss: () => void;
};

// In the order the dialogs opened: the last one is on top.
const openDialogs: OpenDialog[] = [];

export const registerOpenDialog = (dialog: OpenDialog) => {
  openDialogs.push(dialog);

  return () => {
    const index = openDialogs.indexOf(dialog);

    if (index !== -1) {
      openDialogs.splice(index, 1);
    }
  };
};

export const hasOpenDialog = () => openDialogs.length > 0;

/**
 * Asks the topmost dialog to close, unless the URL drives it. Returns whether there was one to ask:
 * it may still refuse, as it does for Escape.
 */
export const dismissTopDialog = () => {
  const top = openDialogs.at(-1);

  if (!top || top.urlBound) {
    return false;
  }

  top.dismiss();

  return true;
};
