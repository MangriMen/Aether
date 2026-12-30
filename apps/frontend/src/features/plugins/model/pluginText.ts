/**
 * Characters that are not seen but change what is read: control and formatting characters (bidi
 * overrides among them), line separators, fillers that look like nothing and every space but
 * the plain one.
 */
const INVISIBLE = String.raw`[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]|(?! )\p{Zs}`;

const INVISIBLE_CHAR = new RegExp(INVISIBLE, 'gu');
const INVISIBLE_OR_SPACE_RUN = new RegExp(`(?:${INVISIBLE}| )+`, 'gu');

const toCodePointMark = (char: string) =>
  `⟨U+${(char.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}⟩`;

/**
 * A technical string of a plugin (a program, an argument, a host) with what is not seen written
 * out: it must read as what it is. For display only, never to be sent back.
 */
export const showInvisible = (text: string): string =>
  text.replace(INVISIBLE_CHAR, toCodePointMark);

/** A name a plugin gives, as one line of plain words that cannot reorder the text around it. */
export const cleanPluginText = (text: string): string =>
  text.replace(INVISIBLE_OR_SPACE_RUN, ' ').trim();
