// Every function takes the language as an argument: read inside a tracked scope, it makes the
// text follow a change of language. There is no default, and dayjs has no global language set.
import { dayjs } from './dayjs';

/** A moment as the backend sends it, or already a `Date`. */
type DateInput = string | number | Date;

// A dayjs object keeps the language it was created with, so it is made here, per call.
const inLocale = (date: DateInput, locale: string) =>
  dayjs(date).locale(locale);

/** `January 5, 2026 3:30 PM` — `5 января 2026 г., 15:30` in Russian. */
export const formatTime = (date: DateInput, locale: string): string =>
  inLocale(date, locale).format('LLL');

/** `01/05/2026 3:30 PM`, for a list where the full date is too long. */
export const formatShortDateTime = (date: DateInput, locale: string): string =>
  inLocale(date, locale).format('L LT');

/** `5 days ago`, counted from now at the moment of the call. */
export const formatRelativeTime = (date: DateInput, locale: string): string =>
  inLocale(date, locale).fromNow();

/** A length of time rounded to its largest unit: `5 minutes`, `2 days`. */
export const humanizeDuration = (seconds: number, locale: string): string =>
  dayjs.duration(seconds, 's').locale(locale).humanize();
