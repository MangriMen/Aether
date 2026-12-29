const HOUR = 3600;
const MINUTE = 60;

/**
 * A time played for a column: whole hours, or minutes below one, so that two of them can be
 * compared at a glance. Nothing when there was no play.
 */
export const formatPlayedHours = (seconds: number, locale: string): string => {
  if (seconds <= 0) {
    return '';
  }

  const [value, unit] =
    seconds < HOUR
      ? [Math.max(1, Math.floor(seconds / MINUTE)), 'minute']
      : [Math.floor(seconds / HOUR), 'hour'];

  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit,
    unitDisplay: 'short',
  }).format(value);
};
