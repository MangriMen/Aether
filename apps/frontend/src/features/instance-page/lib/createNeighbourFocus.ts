import { returnFocus } from '@/shared/ui-kit';

/**
 * Call on the press of a button that may be gone by the time its dialog closes, which then would
 * return the focus nowhere. Gives the dialog's `onCloseAutoFocus`: what stands nearest in the tab
 * of the page takes it.
 */
export const createNeighbourFocus = () => {
  const opener = document.activeElement;
  const tab = opener?.closest('[role="tabpanel"]');
  const around: Element[] = [];

  // The row of the button may be rebuilt with it, so all that is around is remembered. Not past
  // the tab: with the page left, the nearest would be some button of the window's frame.
  let element = opener?.parentElement;

  while (element && tab?.contains(element)) {
    around.push(element);
    element = element.parentElement;
  }

  return (event: Event) => {
    if (opener?.isConnected) {
      return;
    }

    const neighbour = around
      .find((element) => element.isConnected)
      ?.querySelector<HTMLElement>('input, button');

    if (neighbour) {
      event.preventDefault();
      returnFocus(neighbour);
    }
  };
};
