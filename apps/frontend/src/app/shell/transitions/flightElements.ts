import { FLIGHT_PARTS, type Flight, type FlightPlace } from './flightPairs';

/** The area of the page, apart from the title bar and the sidebar. */
export const PAGE_SELECTOR = '[data-page]';

const SCOPE_SELECTOR = '[data-flight-scope]';

/**
 * Whether what follows a sticky bar has gone under it. A flight is drawn above everything, so
 * from there it would start on top of the bar.
 */
const isCoveredAt = (element: Element, y: number): boolean =>
  [...document.querySelectorAll('[data-flight-cover]')].some(
    (cover) =>
      cover.compareDocumentPosition(element) ===
        Node.DOCUMENT_POSITION_FOLLOWING &&
      y < cover.getBoundingClientRect().bottom,
  );

/** Whether the middle of the element is on the screen, not scrolled or filtered away. */
const isSeen = (element: Element): boolean => {
  const rect = element.getBoundingClientRect();

  if (!rect.width || !rect.height) {
    return false;
  }

  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  let parent = element.parentElement;

  while (parent) {
    if (/auto|scroll|hidden/.test(getComputedStyle(parent).overflowY)) {
      const clip = parent.getBoundingClientRect();

      if (x < clip.left || x > clip.right || y < clip.top || y > clip.bottom) {
        return false;
      }
    }

    parent = parent.parentElement;
  }

  return (
    x >= 0 &&
    x <= window.innerWidth &&
    y >= 0 &&
    y <= window.innerHeight &&
    !isCoveredAt(element, y)
  );
};

// A canvas nothing was drawn on still has the size every canvas is born with.
const isBlank = (canvas: HTMLCanvasElement): boolean =>
  canvas.width === 300 && canvas.height === 150;

const readPlace = (scope: Element): FlightPlace<HTMLElement> => {
  const place: FlightPlace<HTMLElement> = {};

  for (const part of FLIGHT_PARTS) {
    const element = scope.querySelector<HTMLElement>(`[data-flight="${part}"]`);

    if (element && isSeen(element)) {
      place[part] = element;
    }
  }

  return place;
};

const isOfInstance = (scope: Element, instanceId: string): boolean =>
  scope.getAttribute('data-flight-scope') === instanceId;

/** Where the instance is seen on the page now. */
export const findPlaceOnPage = (
  instanceId: string,
): FlightPlace<HTMLElement> => {
  const scopes = document
    .querySelector(PAGE_SELECTOR)
    ?.querySelectorAll(SCOPE_SELECTOR);

  for (const scope of scopes ?? []) {
    if (isOfInstance(scope, instanceId)) {
      const place = readPlace(scope);

      if (place.picture || place.island) {
        return place;
      }
    }
  }

  return {};
};

/**
 * Where a flight starts: the place that was pressed, in the sidebar too, else the one seen on
 * the page. A picture not drawn yet does not fly.
 */
export const findSource = (
  instanceId: string,
  pressed: Element | undefined,
): FlightPlace<HTMLElement> => {
  const scope = pressed?.isConnected ? pressed.closest(SCOPE_SELECTOR) : null;
  const place =
    scope && isOfInstance(scope, instanceId)
      ? readPlace(scope)
      : findPlaceOnPage(instanceId);

  for (const part of FLIGHT_PARTS) {
    const canvas = place[part]?.querySelector('canvas');

    if (canvas && isBlank(canvas)) {
      delete place[part];
    }
  }

  return place;
};

/**
 * The island of the new page is drawn a few frames later. Until then it shows the picture of
 * the island that flies to it, so that there is no empty canvas in between.
 */
export const carryIsland = ({ from, to }: Flight<HTMLElement>): void => {
  // Only island to island: a cube in place of an island, or the other way, would jump.
  if (from.dataset.flight !== 'island' || to.dataset.flight !== 'island') {
    return;
  }

  const source = from.querySelector('canvas');
  const target = to.querySelector('canvas');

  if (!source || !target || !isBlank(target)) {
    return;
  }

  target.width = source.width;
  target.height = source.height;
  target.getContext('2d')?.drawImage(source, 0, 0);
};
