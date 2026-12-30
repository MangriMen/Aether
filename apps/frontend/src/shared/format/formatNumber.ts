/** A whole number with the digits grouped as the language writes it. */
export const formatNumber = (value: number, locale: string): string =>
  new Intl.NumberFormat(locale).format(value);
