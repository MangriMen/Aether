import { deserializeThemeContext } from './migrateThemeContext';
import { THEME_STATE_LS_KEY } from './themeConstants';

// Stands in the storage while a page flight is on. One found at the start means the app went
// down, or hung, in the middle of it. WebKitGTK writes the storage from a process of its own,
// so the entry outlives the crash that comes right after it.
const PAGE_FLIGHT_MARK_LS_KEY = 'page-flight-mark';

export const markPageFlight = () => {
  localStorage.setItem(PAGE_FLIGHT_MARK_LS_KEY, 'true');
};

export const clearPageFlightMark = () => {
  localStorage.removeItem(PAGE_FLIGHT_MARK_LS_KEY);
};

/**
 * Turns the flights off in the stored theme when the last run left one unfinished: on, they
 * could take the app down at every change of page. Call before the theme is read.
 */
export const stopUnfinishedPageFlights = () => {
  if (localStorage.getItem(PAGE_FLIGHT_MARK_LS_KEY) === null) {
    return;
  }

  const theme = deserializeThemeContext(
    localStorage.getItem(THEME_STATE_LS_KEY) ?? 'null',
  );

  localStorage.setItem(
    THEME_STATE_LS_KEY,
    JSON.stringify({
      ...theme,
      pageFlights: false,
      isPageFlightsStopped: true,
    }),
  );
  // Last: a start cut short here comes to it again.
  clearPageFlightMark();
};
