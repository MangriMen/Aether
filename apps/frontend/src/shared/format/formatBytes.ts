const UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const;

interface FormatBytesOptions {
  /** Fixed number of fraction digits (also for bytes), so values do not jump. */
  fractionDigits?: number;
}

/**
 * A size in bytes as people read it, in the language of the interface:
 * `0 B`, `1.5 MB` — `1,5 МБ` in Russian. Steps of 1024, as file managers do.
 */
export const formatBytes = (
  bytes: number,
  locale: string,
  options?: FormatBytesOptions,
): string => {
  let value = Math.max(0, bytes);
  let unit = 0;

  // From 1023.5 a value is shown rounded to 1,024, so it belongs to the next unit.
  while (value >= 1023.5 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }

  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: UNITS[unit],
    // The short English form of a byte has no plural: "53 byte".
    unitDisplay: unit === 0 && locale.startsWith('en') ? 'long' : 'short',
    ...(options?.fractionDigits === undefined
      ? { maximumFractionDigits: unit === 0 || value >= 100 ? 0 : 1 }
      : {
          minimumFractionDigits: options.fractionDigits,
          maximumFractionDigits: options.fractionDigits,
        }),
  }).format(value);
};

/** The total of sizes that may be missing: specta exports `f64` as `number | null`. */
export const sumBytes = (entries: { bytes: number | null }[]): number =>
  entries.reduce((sum, entry) => sum + (entry.bytes ?? 0), 0);
