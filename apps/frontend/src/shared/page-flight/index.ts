/**
 * How a feature asks for a flight out of its dialog. `app/shell`, which flies, answers; features
 * cannot import it.
 */
export type DialogFlight = (flight: {
  /** The instance that appears on the page under the dialog. */
  subjectId: string;
  /** What flies out of the dialog. */
  source: HTMLElement;
  close: () => void;
}) => boolean;

let prepare: () => DialogFlight | undefined = () => undefined;

/** `undefined` when nothing flies now: then there is nothing to wait for. */
export const prepareDialogFlight = () => prepare();

/** Returns what takes the handler away again. */
export const setDialogFlightHandler = (
  handler: () => DialogFlight | undefined,
): (() => void) => {
  prepare = handler;

  return () => {
    prepare = () => undefined;
  };
};
