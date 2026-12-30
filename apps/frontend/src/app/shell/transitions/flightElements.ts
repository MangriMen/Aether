import { FLIGHT_PARTS, type Flight, type FlightPlace } from './flightPairs';

/** The area of the page, apart from the title bar and the sidebar. */
export const PAGE_SELECTOR = '[data-page]';

const SCOPE_SELECTOR = '[data-flight-scope]';

/**
 * Whether what follows a sticky bar has gone under it. A flight is drawn above everything, so
 * from there it would start on top of the bar. Only what scrolls with the bar can go under it.
 */
const isCoveredAt = (element: Element, y: number): boolean =>
  [...document.querySelectorAll('[data-flight-cover]')].some(
    (cover) =>
      cover.parentElement?.contains(element) === true &&
      cover.compareDocumentPosition(element) ===
        Node.DOCUMENT_POSITION_FOLLOWING &&
      y < cover.getBoundingClientRect().bottom,
  );

/** Faded out, as a button of a card is until the pointer is on it. Visibility is inherited. */
const isHidden = (element: Element): boolean => {
  if (getComputedStyle(element).visibility === 'hidden') {
    return true;
  }

  for (let node: Element | null = element; node; node = node.parentElement) {
    if (getComputedStyle(node).opacity === '0') {
      return true;
    }
  }

  return false;
};

/** Whether the middle of the element is on the screen, not scrolled, filtered or faded away. */
export const isSeen = (element: Element): boolean => {
  const rect = element.getBoundingClientRect();

  if (!rect.width || !rect.height || isHidden(element)) {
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

const isOfSubject = (scope: Element, subjectId: string): boolean =>
  scope.getAttribute('data-flight-scope') === subjectId;

/** Where the instance or the mod is seen on the page now. */
export const findPlaceOnPage = (
  subjectId: string,
): FlightPlace<HTMLElement> => {
  const scopes = document
    .querySelector(PAGE_SELECTOR)
    ?.querySelectorAll(SCOPE_SELECTOR);

  for (const scope of scopes ?? []) {
    if (isOfSubject(scope, subjectId)) {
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
  subjectId: string,
  pressed: Element | undefined,
): FlightPlace<HTMLElement> => {
  const scope = pressed?.isConnected ? pressed.closest(SCOPE_SELECTOR) : null;
  const place =
    scope && isOfSubject(scope, subjectId)
      ? readPlace(scope)
      : findPlaceOnPage(subjectId);

  for (const part of FLIGHT_PARTS) {
    const canvas = place[part]?.querySelector('canvas');
    const image = place[part]?.querySelector('img');

    // Neither does a picture still on its way.
    if ((canvas && isBlank(canvas)) || image?.complete === false) {
      delete place[part];
    }
  }

  return place;
};

/**
 * The island of the new page is drawn a few frames later. Until then it shows what flies to it,
 * an island or a cube, so that there is no empty canvas in between.
 */
export const carryIsland = ({ from, to }: Flight<HTMLElement>): void => {
  // The island canvas keeps the proportions of what it is given, the cube canvas would stretch it.
  if (to.dataset.flight !== 'island') {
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
