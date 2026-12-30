import type { CubeMoment, CubeRequest } from './cubePicture';

import {
  createCubeFlight,
  getCubeBlockCount,
  getCubeHeights,
  stepCubeFlight,
  type CubeFlight,
} from './cubeFlight';
import {
  getInstallTarget,
  isKnownAtStart,
  isShowDone,
  startShow,
  stepShow,
  type InstallShow,
  type Standing,
} from './installShow';

/** An install seen on one canvas. */
export interface CubeView {
  request: CubeRequest;
  show: InstallShow;
  flight: CubeFlight;
  /** Whether what it shows rests on something known of the install. */
  isKnown: boolean;
}

const getTarget = ({ request }: CubeView) =>
  getInstallTarget(request.state, request.progress);

const snap = (view: CubeView): void => {
  view.show = { ...view.show, shown: getTarget(view).shown };
  view.flight = createCubeFlight(view.show.shown);
};

export const createCubeView = (
  request: CubeRequest,
  standing: Standing | undefined,
): CubeView => {
  const show = startShow(standing, request.seed, request.progress);

  return {
    request,
    show,
    flight: createCubeFlight(show.shown),
    isKnown: isKnownAtStart(request, standing),
  };
};

export const updateCubeView = (view: CubeView, request: CubeRequest): void => {
  view.request = request;

  // A canvas that came before the first report shows it at once, as one that came after.
  if (!view.isKnown && request.isKnown) {
    view.isKnown = true;
    snap(view);
  }
};

/** Moves the view on; true when the cube looks different. */
export const stepCubeView = (view: CubeView, seconds: number): boolean => {
  const { show, flight, request } = view;
  view.show = stepShow(show, getTarget(view), seconds);
  view.flight = stepCubeFlight(
    flight,
    getCubeBlockCount(view.show.shown),
    request.style,
    seconds,
  );

  return (
    view.show.frame !== show.frame ||
    view.flight.landed !== flight.landed ||
    view.flight.air.length > 0 ||
    flight.air.length > 0
  );
};

/** Whether nothing moves until the next report. */
export const isCubeViewResting = (view: CubeView): boolean =>
  isShowDone(view.show, getTarget(view)) &&
  view.flight.air.length === 0 &&
  view.flight.landed === getCubeBlockCount(view.show.shown);

/** Whether the install has been seen to its end. */
export const isCubeViewOver = (view: CubeView): boolean =>
  view.request.state !== 'installing' && isCubeViewResting(view);

export const getCubeMoment = ({ show, flight }: CubeView): CubeMoment => ({
  placedBlocks: flight.landed,
  air: getCubeHeights(flight),
  frameLeft: show.frame,
});
