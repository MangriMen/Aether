import { createSignal, untrack, type Accessor, type Setter } from 'solid-js';

import type { LineFilter } from '../model/logLines';
import type { LogTasks } from './createLogTasks';

import { readGameLogAfter, readGameLogBefore } from '../api/gameLogApi';
import { WHOLE_FILE_PAGE_BYTES } from '../model/constants';
import {
  appendText,
  holdsWholeFile,
  prependPage,
  windowEnd,
  windowLineCount,
  windowStart,
  type LogWindow,
} from '../model/logWindow';

export type LogPagerProps = {
  /** The reads run outside any reactive scope and want the value of the moment. */
  instanceId: () => string;
  sourceId: () => string | undefined;
  window: Accessor<LogWindow>;
  setWindow: Setter<LogWindow>;
  /** What the lines read must match, when the log is searched through rather than held whole. */
  windowFilter: () => LineFilter | undefined;
  tasks: LogTasks;
  setLoadingOlder: (loading: boolean) => void;
  /** The file got shorter than what was read of it, so it is another one. */
  onReplaced: () => void;
};

/** Reads more of the log into the window: older lines above it, newer ones below it. */
export const createLogPager = ({
  instanceId,
  sourceId,
  window,
  setWindow,
  windowFilter,
  tasks,
  setLoadingOlder,
  onReplaced,
}: LogPagerProps) => {
  // A read that failed leaves the window short of lines, and the reader has to be told.
  const [olderFailed, setOlderFailed] = createSignal(false);
  const [newerFailed, setNewerFailed] = createSignal(false);

  /** Runs a read and remembers its failure, unless the view moved on meanwhile. */
  const remember = async (
    setFailed: (failed: boolean) => void,
    current: number,
    read: () => Promise<void>,
  ) => {
    setFailed(false);

    try {
      await read();
    } catch (err) {
      if (current === tasks.current()) {
        setFailed(true);
      }

      throw err;
    }
  };

  const whileLoadingOlder = async (read: () => Promise<unknown>) => {
    setLoadingOlder(true);

    try {
      await read();
    } finally {
      setLoadingOlder(false);
    }
  };

  const reset = () => {
    setOlderFailed(false);
    setNewerFailed(false);
  };

  /**
   * Adds what the file has past the window. With `wholeLines` a line still being written is
   * left for the next read.
   */
  const readToEnd = async (
    current: number,
    source: string,
    wholeLines = false,
  ) => {
    for (;;) {
      const page = await readGameLogAfter(
        instanceId(),
        source,
        windowEnd(window()),
      );

      if (current !== tasks.current()) {
        return;
      }

      if (page.size < windowEnd(window())) {
        onReplaced();
        return;
      }

      if (wholeLines && !page.hasMoreAfter && !page.text.endsWith('\n')) {
        return;
      }

      if (page.end > windowEnd(window())) {
        setWindow((w) =>
          appendText(w, page.start, page.end, page.text, windowFilter()),
        );
      }

      if (!page.hasMoreAfter) {
        // Nothing is missing at the end any more, whichever read had failed to get it.
        setNewerFailed(false);
        return;
      }

      if (page.end === page.start) {
        return;
      }
    }
  };

  /** One page above the window; false when there is nothing above it or the view moved on. */
  const readOlderPage = async (current: number, maxBytes?: number) => {
    const source = sourceId();
    const state = untrack(window);

    if (
      current !== tasks.current() ||
      source === undefined ||
      !state.hasMoreBefore
    ) {
      return false;
    }

    const page = await readGameLogBefore(
      instanceId(),
      source,
      windowStart(state),
      maxBytes,
    );

    if (current !== tasks.current()) {
      return false;
    }

    setWindow((w) => prependPage(w, page, windowFilter()));

    return true;
  };

  // A log held whole is read to its start; one that is searched, until its matches fill the window.
  const wantsRestOfFile = (state: LogWindow) =>
    holdsWholeFile(state) ||
    (windowFilter() !== undefined && windowLineCount(state) < state.maxLines);

  /** A log small enough to hold whole is read to its start right after its end, in the background. */
  const readRestOfFile = (current: number) =>
    whileLoadingOlder(async () => {
      while (
        current === tasks.current() &&
        wantsRestOfFile(untrack(window)) &&
        (await readOlderPage(current, WHOLE_FILE_PAGE_BYTES))
      ) {
        // Each page is added above the reader's place; the next one is asked for at once.
      }
    });

  /** One page below the window, when it was moved up from the end of a large file. */
  const readNewerPage = async (current: number) => {
    const source = sourceId();
    const state = untrack(window);

    if (
      current !== tasks.current() ||
      source === undefined ||
      state.tailLoaded
    ) {
      return;
    }

    const page = await readGameLogAfter(instanceId(), source, windowEnd(state));

    if (current !== tasks.current()) {
      return;
    }

    if (page.size < windowEnd(state)) {
      onReplaced();
      return;
    }

    setWindow((w) => ({
      ...appendText(w, page.start, page.end, page.text, windowFilter()),
      tailLoaded: !page.hasMoreAfter,
    }));
  };

  const loadRestOfFile = (current: number) =>
    remember(setOlderFailed, current, () => readRestOfFile(current));

  // A log held whole has lines above only when reading it through broke off, so that is resumed.
  const readOlder = (current: number) => {
    if (wantsRestOfFile(untrack(window))) {
      return loadRestOfFile(current);
    }

    return remember(setOlderFailed, current, () =>
      whileLoadingOlder(() => readOlderPage(current)),
    );
  };

  const readNewer = (current: number) =>
    remember(setNewerFailed, current, () => readNewerPage(current));

  /** `readToEnd` for lines the reader is owed, so a failure of it is shown. */
  const readUntilEnd = (current: number, source: string) =>
    remember(setNewerFailed, current, () => readToEnd(current, source));

  const loadOlder = () => {
    const current = tasks.current();

    // A searched log is read through by itself, from the end.
    if (windowFilter() !== undefined) {
      return Promise.resolve();
    }

    return tasks.enqueue(() => readOlder(current));
  };

  const loadNewer = () => {
    const current = tasks.current();

    return tasks.enqueue(() => readNewer(current));
  };

  /** Runs again what failed. */
  const retry = () => {
    const current = tasks.current();

    return tasks.enqueue(async () => {
      if (untrack(olderFailed)) {
        await readOlder(current);
      }

      const source = sourceId();

      if (!untrack(newerFailed) || source === undefined) {
        return;
      }

      // Lines announced for the end of the file are read to it; a page further up, by itself.
      await (untrack(window).tailLoaded
        ? readUntilEnd(current, source)
        : readNewer(current));
    });
  };

  return {
    readToEnd,
    readUntilEnd,
    loadOlder,
    loadRestOfFile,
    loadNewer,
    retry,
    reset,
    olderFailed,
    newerFailed,
  };
};
