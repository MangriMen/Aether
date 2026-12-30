import type { DialogFlight } from '@/shared/page-flight';

import type { createFlightTransition } from './flightTransition';

import { findPlaceOnPage, isSeen } from './flightElements';

// Of anything but the dialog the flight starts in: it would be flown over.
const isCoveredBeside = (source: Element): boolean =>
  [
    ...document.querySelectorAll(
      '[role="dialog"], [role="alertdialog"], [role="menu"]',
    ),
  ].some(
    (layer) => !layer.hasAttribute('data-closed') && !layer.contains(source),
  );

/**
 * Flies `source` out of its dialog to where the instance is seen on the page, closing the
 * dialog as the old state is captured. `false`: nothing flies, and the caller closes it.
 */
export const flyFromDialog = (
  flight: ReturnType<typeof createFlightTransition>,
  { subjectId, source, close }: Parameters<DialogFlight>[0],
): boolean => {
  const place = findPlaceOnPage(subjectId);

  if (
    !(place.picture || place.island) ||
    source.closest('[data-closed]') ||
    !isSeen(source) ||
    isCoveredBeside(source)
  ) {
    return false;
  }

  flight.start({
    subjectId,
    from: { picture: source },
    navigate: () => {
      // The one that flies is not to stay behind in the closing dialog.
      source.style.visibility = 'hidden';
      close();
    },
    isPop: false,
    onArrived: () => {},
    onEnd: () => {
      source.style.visibility = '';
      // Given way before the update: the dialog of a created instance still closes.
      close();
    },
  });

  return true;
};
