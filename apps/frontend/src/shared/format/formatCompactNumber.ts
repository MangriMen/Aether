/** A count shortened to read at a glance: `82.69K` — `82,69 тыс.` in Russian. */
export const formatCompactNumber = (
  value: number | bigint,
  locale: string,
): string =>
  new Intl.NumberFormat(locale, {
    notation: 'compact',
    compactDisplay: 'short',
    maximumFractionDigits: 2,
  }).format(value);
