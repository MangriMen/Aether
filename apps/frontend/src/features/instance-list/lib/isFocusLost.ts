/** Nothing has the focus, or a dialog on its way out still holds it and may give it nowhere. */
export const isFocusLost = () => {
  const active = document.activeElement;

  return (
    active === document.body ||
    !!active?.closest('[role="dialog"][data-closed]')
  );
};
