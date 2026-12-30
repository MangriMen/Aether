import { describe, expect, it } from 'vitest';

import { showInvisible } from '../pluginText';

describe('showInvisible', () => {
  it.each([
    ['a\u202Eb', 'a⟨U+202E⟩b'],
    ['a\u0000b\nc', 'a⟨U+0000⟩b⟨U+000A⟩c'],
    ['a\u00A0b\u3000c', 'a⟨U+00A0⟩b⟨U+3000⟩c'],
    ['a\u200Bb\u2800c', 'a⟨U+200B⟩b⟨U+2800⟩c'],
    ['a\uFFFCb', 'a⟨U+FFFC⟩b'],
    ['a\u{1D159}b\u{16FE4}c\u{13441}', 'a⟨U+1D159⟩b⟨U+16FE4⟩c⟨U+13441⟩'],
    ['a\uE000b\u{F0000}', 'a⟨U+E000⟩b⟨U+F0000⟩'],
    ['a\u0301\u0301\u0301\u0301\u0301', 'a\u0301\u0301\u0301⟨U+0301⟩⟨U+0301⟩'],
    ['a\u0301\u0301\u0301\u302E\u0301', 'a\u0301\u0301\u0301⟨U+302E⟩⟨U+0301⟩'],
    // Ordinary writing stays as it is, composed or not.
    ['/cache/a b-1.jar', '/cache/a b-1.jar'],
    ['йё é Việt', 'йё é Việt'],
    ['й ё é Việt'.normalize('NFD'), 'й ё é Việt'.normalize('NFD')],
    ['ไม้ที่ שָׁלוֹם', 'ไม้ที่ שָׁלוֹם'],
  ])('%j reads as %j', (text, shown) => {
    expect(showInvisible(text)).toBe(shown);
  });
});
