/**
 * Call on the press, before its button is disabled by the wait: a dialog opened later finds the
 * focus gone, and by itself would return it nowhere. Gives the dialog's `onCloseAutoFocus`.
 */
export const rememberFocus = () => {
  const { activeElement, body } = document;
  const opener =
    activeElement instanceof HTMLElement && activeElement !== body
      ? activeElement
      : undefined;

  return (event: Event) => {
    if (opener?.isConnected) {
      event.preventDefault();
      opener.focus();
    }
  };
};
