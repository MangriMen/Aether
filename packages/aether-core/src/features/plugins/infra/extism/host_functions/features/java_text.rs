//! Whether Java gets an argument as the launcher wrote it.
//!
//! Java reads its command line in the encoding of the system, not in Unicode. A letter that is not
//! in it becomes a similar one or `?`, and on Windows Java then takes `?` in an argument for a
//! pattern and puts the files that fit in its place. So it would open `evil.dat` for `ｅvil.dat`,
//! while the launcher looks for the name it was given.

/// An argument this is `false` for says nothing about what the program opens.
pub(super) fn reaches_java_unchanged(text: &str) -> bool {
    text.is_ascii() || is_in_system_encoding(text)
}

#[cfg(windows)]
fn is_in_system_encoding(text: &str) -> bool {
    // SAFETY: takes nothing and only reads a setting.
    is_in_code_page(unsafe { windows_sys::Win32::Globalization::GetACP() }, text)
}

#[cfg(windows)]
fn is_in_code_page(code_page: u32, text: &str) -> bool {
    use windows_sys::Win32::Globalization::{CP_UTF8, WC_NO_BEST_FIT_CHARS, WideCharToMultiByte};

    // Java 8 reads the code page of the system's language even when Windows is set to UTF-8.
    if code_page == CP_UTF8 {
        return false;
    }
    // Java's own tables have another character, or none, for the bytes Windows writes these as. The
    // last three are all there are by the tables of OpenJDK 8 and 25; 950 is with Hong Kong's set.
    let is_read_otherwise = |char: char| {
        char.is_control()
            || matches!(char, '\u{e000}'..='\u{f8ff}')
            || matches!(
                (code_page, char),
                (936, '€' | '⊕') | (950, '▓') | (1255, '\u{5ba}')
            )
    };
    if text.contains(is_read_otherwise) {
        return false;
    }

    let wide: Vec<u16> = text.encode_utf16().collect();
    // No other code page takes more than two bytes for a unit; one that does fails the call.
    let mut bytes = vec![0_u8; wide.len() * 2];
    let (Ok(wide_len), Ok(bytes_len)) = (i32::try_from(wide.len()), i32::try_from(bytes.len()))
    else {
        return false;
    };
    let mut has_replaced = 0;
    // SAFETY: both pointers come with the lengths of their buffers, and the call writes only to
    // `bytes` and `has_replaced`, which outlive it.
    let written = unsafe {
        WideCharToMultiByte(
            code_page,
            WC_NO_BEST_FIT_CHARS,
            wide.as_ptr(),
            wide_len,
            bytes.as_mut_ptr(),
            bytes_len,
            std::ptr::null(),
            &raw mut has_replaced,
        )
    };
    let Some(bytes) = usize::try_from(written)
        .ok()
        .and_then(|len| bytes.get(..len))
    else {
        return false;
    };

    // The second byte of some East Asian letters is that of a backslash, and Java parts its
    // command line byte by byte: one before a quote would keep the argument open.
    let has_same_backslashes =
        bytes.split(|byte| *byte == b'\\').count() == text.split('\\').count();
    written > 0 && has_replaced == 0 && has_same_backslashes
}

#[cfg(not(windows))]
fn is_in_system_encoding(_text: &str) -> bool {
    // On macOS Java reads names as UTF-8 whatever the locale.
    cfg!(target_os = "macos")
        || has_utf8_locale(&super::super::super::super::plugin_utils::isolated_env())
}

/// Whether a program started with `env` reads text as UTF-8.
#[cfg(any(test, not(windows)))]
fn has_utf8_locale(env: &std::collections::BTreeMap<String, String>) -> bool {
    ["LC_ALL", "LANG"]
        .iter()
        .filter_map(|name| env.get(*name))
        .find(|locale| !locale.is_empty())
        .is_some_and(|locale| {
            let locale = locale.to_ascii_lowercase();
            locale.contains(".utf-8") || locale.contains(".utf8")
        })
}

#[cfg(test)]
mod tests {
    use super::*;
    use rstest::rstest;

    #[cfg(windows)]
    #[rstest]
    #[case::own_letters(1251, r"D:\Мои паки\pack.toml", true)]
    #[case::letters_of_another_page(1252, "паки", false)]
    #[case::similar_letter(1251, "\u{ff45}vil.dat", false)]
    #[case::letter_with_a_mark(1252, "\u{113}vil.dat", false)]
    #[case::similar_quote(1252, "a\u{ff02}b", false)]
    #[case::similar_backslash(1252, "\u{ff3c}\u{ff3c}srv", false)]
    #[case::japanese(932, r"D:\日本\pack.toml", true)]
    #[case::backslash_in_a_letter(932, "表", false)]
    #[case::utf8(65001, "паки", false)]
    #[case::control_byte(1251, "\u{98}.jar", false)]
    #[case::private_letter(1253, "\u{f8f9}.jar", false)]
    #[case::euro_in_gbk(936, "€.jar", false)]
    #[case::euro_elsewhere(1251, "€.jar", true)]
    #[case::circled_plus_in_gbk(936, "⊕.jar", false)]
    #[case::shade_in_big5(950, "▓.jar", false)]
    #[case::hebrew_point(1255, "\u{5ba}.jar", false)]
    fn should_take_only_text_the_code_page_keeps(
        #[case] code_page: u32,
        #[case] text: &str,
        #[case] expected: bool,
    ) {
        assert_eq!(is_in_code_page(code_page, text), expected);
    }

    #[rstest]
    #[case::lang(&[("LANG", "ru_RU.UTF-8")], true)]
    #[case::short_spelling(&[("LANG", "C.utf8")], true)]
    #[case::all_wins(&[("LANG", "ru_RU.UTF-8"), ("LC_ALL", "C")], false)]
    #[case::empty_is_unset(&[("LANG", "ru_RU.UTF-8"), ("LC_ALL", "")], true)]
    #[case::other_encoding(&[("LANG", "ru_RU.KOI8-R")], false)]
    #[case::nothing(&[], false)]
    fn should_tell_a_utf8_locale(#[case] env: &[(&str, &str)], #[case] expected: bool) {
        let env = env
            .iter()
            .map(|(name, value)| ((*name).to_owned(), (*value).to_owned()))
            .collect();

        assert_eq!(has_utf8_locale(&env), expected);
    }
}
