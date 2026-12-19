const IS_DEBUG_KEY = 'aether:debug';

const readIsDebug = () => {
  try {
    return localStorage.getItem(IS_DEBUG_KEY) === 'true';
  } catch {
    return false;
  }
};

// A plain value: the loggers read it outside any component, and nothing reacts to it.
let debug = readIsDebug();

export const isDebug = () => debug;

/** Stored as JSON, as `makePersisted` kept it before. */
export const setIsDebug = (value: boolean) => {
  debug = value;

  try {
    localStorage.setItem(IS_DEBUG_KEY, JSON.stringify(value));
  } catch {
    // Storage is unavailable: the value lasts until reload
  }

  return value;
};
