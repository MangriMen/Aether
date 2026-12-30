/**
 * Characters that are not seen but change what is read: control and formatting characters (bidi
 * overrides among them), line separators, private use characters, which fonts need not draw,
 * blanks and fillers that look like nothing and every space but the plain one.
 */
const INVISIBLE = String.raw`[\p{Cc}\p{Cf}\p{Co}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800\uFFFC\u{13441}\u{13442}\u{16FE4}\u{1D159}]|(?! )\p{Zs}`;

// Writing puts no more than three marks on one letter; a longer stack covers the lines around.
// The few spacing marks listed change places with accents when text is drawn, so they would
// otherwise split the count without splitting the stack.
const MARK = String.raw`[\p{Mn}\p{Me}\u302E\u302F\u{1D165}\u{1D166}\u{1D16D}-\u{1D172}\u{16FF0}\u{16FF1}]`;
const EXCESS_MARK = `(?<=${MARK}{3})${MARK}`;

const UNREADABLE_CHAR = new RegExp(`${INVISIBLE}|${EXCESS_MARK}`, 'gu');
const EXCESS_MARKS = new RegExp(EXCESS_MARK, 'gu');
const INVISIBLE_OR_SPACE_RUN = new RegExp(`(?:${INVISIBLE}| )+`, 'gu');

const toCodePointMark = (char: string) =>
  `⟨U+${(char.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}⟩`;

/**
 * A technical string of a plugin (a program, an argument, a host) with what is not seen written
 * out: it must read as what it is. For display only, never to be sent back.
 */
export const showInvisible = (text: string): string =>
  text.replace(UNREADABLE_CHAR, toCodePointMark);

/** A name a plugin gives, as one line of plain words that cannot reorder the text around it. */
export const cleanPluginText = (text: string): string =>
  text.replace(EXCESS_MARKS, '').replace(INVISIBLE_OR_SPACE_RUN, ' ').trim();
