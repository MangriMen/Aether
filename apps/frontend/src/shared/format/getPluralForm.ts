export type PluralForm = 'one' | 'few' | 'many' | 'other';

/** Which of the forms of a text goes with a whole number in the language. */
export const getPluralForm = (value: number, locale: string): PluralForm =>
  // `zero` and `two` are of neither of the languages of the app.
  new Intl.PluralRules(locale).select(value) as PluralForm;
