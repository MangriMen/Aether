// A source may put anything into a name. Control characters and the ones that turn the
// direction of text would break the line they stand in, and the ones around it.
const UNSAFE_CHARACTERS = /[\p{Cc}\p{Bidi_Control}]+/gu;

export const cleanSourceText = (text: string): string =>
  text.replace(UNSAFE_CHARACTERS, ' ').replace(/\s+/g, ' ').trim();
