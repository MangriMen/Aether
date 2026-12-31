/** The size the widths are measured at. */
export const MEASURE_SIZE = 100;

export type FitNameInput = {
  /** The widths of the words and of a space at `MEASURE_SIZE`. */
  wordWidths: readonly number[];
  spaceWidth: number;
  /** The room there is. */
  width: number;
  height: number;
  min: number;
  max: number;
  /** In sizes of the font. */
  lineHeight: number;
};

const MAX_LINES = 2;
/**
 * The room above the first line for accents and under the last one for tails, in sizes of the
 * font: the lines are tighter than the letters, and what sticks out is cut with the rest.
 */
const LETTER_ROOM = 0.25;

const countLines = (
  wordWidths: readonly number[],
  spaceWidth: number,
  width: number,
): number => {
  let lines = 1;
  let used = 0;

  for (const word of wordWidths) {
    if (word > width) {
      return Infinity;
    }

    if (used === 0) {
      used = word;
    } else if (used + spaceWidth + word <= width) {
      used += spaceWidth + word;
    } else {
      lines += 1;
      used = word;
    }
  }

  return lines;
};

/** The largest size at which a name stands in two lines; `isClipped` when even `min` is too big. */
export const fitNameSize = (input: FitNameInput) => {
  for (let size = input.max; size >= input.min; size -= 1) {
    const scale = MEASURE_SIZE / size;
    const lines = countLines(
      input.wordWidths,
      input.spaceWidth,
      input.width * scale,
    );

    if (
      lines <= MAX_LINES &&
      (lines * input.lineHeight + LETTER_ROOM) * size <= input.height
    ) {
      return { size, isClipped: false };
    }
  }

  return { size: input.min, isClipped: true };
};

/** The largest size of a name in a block of this height: a high block gets larger type. */
export const getMaxNameSize = (
  max: number,
  ofBlock: number,
  blockHeight: number,
): number => Math.min(max, Math.round(ofBlock * blockHeight));

/**
 * The narrowest of the widths, given from narrow to wide, that keeps the name at `comfort` or
 * above; where none does, the one with the largest name.
 */
export const fitNameWidth = (
  input: Omit<FitNameInput, 'width'>,
  widths: readonly number[],
  comfort: number,
) => {
  let best = { size: input.min, isClipped: true, widthIndex: 0 };

  for (const [widthIndex, width] of widths.entries()) {
    const fit = fitNameSize({ ...input, width });

    // Cut at every width so far: a wider one shows more of it.
    if (best.isClipped || fit.size > best.size) {
      best = { ...fit, widthIndex };
    }

    if (!fit.isClipped && fit.size >= comfort) {
      break;
    }
  }

  return best;
};
