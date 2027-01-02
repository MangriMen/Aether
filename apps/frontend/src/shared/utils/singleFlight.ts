/** A call that is let through only when the one before it is done. */
export const singleFlight = (task: () => Promise<void>) => {
  let busy = false;

  return async () => {
    if (busy) {
      return;
    }

    busy = true;

    try {
      await task();
    } finally {
      busy = false;
    }
  };
};
