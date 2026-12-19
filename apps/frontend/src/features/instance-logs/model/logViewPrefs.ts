import { makePersisted } from '@solid-primitives/storage';
import { createSignal } from 'solid-js';

const WRAP_LINES_KEY = 'aether:logs-wrap-lines';

/**
 * Whether long log lines continue on the next row instead of scrolling sideways.
 * Each logs tab makes its own copy, read from storage when it mounts: only one tab
 * is shown at a time, so the copies do not drift apart.
 */
export const createWrapLinesPreference = () =>
  makePersisted(createSignal(false), { name: WRAP_LINES_KEY });
