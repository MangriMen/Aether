// Radians of the turn per pixel of the pointer, and how far the island goes at most.
const PIXELS_PER_RADIAN = 180;
const MAX_ANGLE = 1.3;

// The spring that takes the island after the pointer and back.
const STIFFNESS = 70;
const DAMPING = 13;
// A longer step would make the spring shake; a slow frame is taken in several.
const STEP_MS = 16;
// Nearer than this and slower than this it is not seen to move.
const REST_ANGLE = 0.0006;
const REST_SPEED = 0.004;

export interface Turn {
  /** Radians from the way the island stands. */
  angle: number;
  speed: number;
  /** Where it is drawn to. */
  target: number;
}

export const STANDING: Turn = { angle: 0, speed: 0, target: 0 };

/** The angle the pointer asks for, this many pixels to the right of where it was pressed. */
export const getTurnTarget = (dx: number): number =>
  Math.min(MAX_ANGLE, Math.max(-MAX_ANGLE, -dx / PIXELS_PER_RADIAN));

export const isTurnSettled = ({ angle, speed, target }: Turn): boolean =>
  angle === target && speed === 0;

/** The turn this many milliseconds later. */
export const stepTurn = (turn: Turn, ms: number): Turn => {
  let { angle, speed } = turn;
  const { target } = turn;

  for (let left = ms; left > 0; left -= STEP_MS) {
    const seconds = Math.min(left, STEP_MS) / 1000;
    speed += (STIFFNESS * (target - angle) - DAMPING * speed) * seconds;
    angle += speed * seconds;

    if (Math.abs(target - angle) < REST_ANGLE && Math.abs(speed) < REST_SPEED) {
      return { angle: target, speed: 0, target };
    }
  }

  return { angle, speed, target };
};
