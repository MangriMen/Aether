//! Which files an argument of a plugin's command may name.
//!
//! "Always" covers the files a command loads only as far as the launcher can tell which they are,
//! so an argument it is not sure about is refused: a list of files, a network path, a spelling a
//! program may take apart in its own way. Judged by the text alone and the same on every system,
//! before anything is looked for on disk: opening `\\server\x` already sends the user's credentials
//! to that server.

use crate::shared::safe_path::is_reserved_windows_name;

/// A name the program may open as a file, to be looked for from its working folder.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ArgumentName<'a> {
    pub text: &'a str,
    /// Whether no file by that name is an answer too. When it is not, the text may be a list of
    /// names in a spelling the launcher does not know.
    pub can_be_missing: bool,
}

/// Every name `argument` may stand for: all of it, and the value of `--name=value` on its own.
/// A program is free to take anything for a file name, so an option or a URL is looked for too.
/// `None` when the launcher cannot tell.
pub fn names_in_argument(argument: &str) -> Option<Vec<ArgumentName<'_>>> {
    let mut names = Vec::new();
    let mut text = argument;

    while text.starts_with('-') {
        let value = option_value(text)?;
        names.push(ArgumentName {
            text,
            can_be_missing: true,
        });
        text = value;
    }

    if is_url(text) {
        if !is_plain_url(text) {
            return None;
        }
        names.push(ArgumentName {
            text,
            can_be_missing: true,
        });
    } else if !text.is_empty() {
        names.push(path_name(text)?);
    }

    Some(names)
}

/// The name of a file by a path that is known to be one, not an option or a URL. `None` when the
/// launcher cannot tell which file it is.
pub fn path_name(path: &str) -> Option<ArgumentName<'_>> {
    is_plain_path(path).then(|| ArgumentName {
        text: path,
        can_be_missing: is_simple(path),
    })
}

/// The value of `--name=value`, empty for `--name` and `-x`. `None` for any other spelling: what
/// of it is a name is not known (`-cp`, `-jx.jar`).
fn option_value(option: &str) -> Option<&str> {
    if let Some(long) = option.strip_prefix("--") {
        let (name, value) = long.split_once('=').unwrap_or((long, ""));
        let is_known = !name.is_empty()
            && name
                .chars()
                .all(|char| char.is_ascii_alphanumeric() || char == '-');
        return is_known.then_some(value);
    }

    let mut letters = option.chars().skip(1);
    matches!((letters.next(), letters.next()), (Some(letter), None) if letter.is_ascii_alphanumeric())
        .then_some("")
}

fn is_url(text: &str) -> bool {
    ["http://", "https://"].iter().any(|scheme| {
        text.get(..scheme.len())
            .is_some_and(|start| start.eq_ignore_ascii_case(scheme))
    })
}

fn is_plain_url(url: &str) -> bool {
    !goes_up(url)
        && !url.contains(|char: char| {
            char.is_whitespace() || char.is_control() || matches!(char, '\\' | '"' | ',' | ';')
        })
}

/// Whether a part of `text` is `..`. No file is found by `missing/../a.jar` on Linux and macOS, but
/// a program that tidies the path up first opens `a.jar`; `https://x/../../a.jar` is such a path too.
fn goes_up(text: &str) -> bool {
    text.split(['/', '\\']).any(|part| part == "..")
}

/// Whether `text` can only be one path on this computer.
fn is_plain_path(text: &str) -> bool {
    let is_share_or_device = {
        let mut chars = text.chars();
        let mut is_separator = || matches!(chars.next(), Some('/' | '\\'));
        is_separator() && is_separator()
    };

    !is_share_or_device
        && !goes_up(text)
        && text.trim() == text
        && !text.starts_with(['@', '~', '\''])
        && !text.ends_with('\'')
        && !below_drive(text).contains(|char: char| {
            char.is_control()
                || matches!(
                    char,
                    ':' | ',' | ';' | '%' | '$' | '"' | '*' | '?' | '|' | '<' | '>'
                )
        })
        && !text.split(['/', '\\']).any(is_reserved_windows_name)
}

/// Whether `text` holds nothing that may part one name from the next.
fn is_simple(text: &str) -> bool {
    below_drive(text).chars().all(|char| {
        char.is_alphanumeric() || matches!(char, '.' | '_' | '-' | '+' | '=' | '/' | '\\')
    })
}

/// `text` without the `X:` of an absolute Windows path.
fn below_drive(text: &str) -> &str {
    match text.as_bytes() {
        [letter, b':', b'/' | b'\\', ..] if letter.is_ascii_alphabetic() => &text[2..],
        _ => text,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rstest::rstest;

    #[rstest]
    #[case::empty("", &[])]
    #[case::short_option("-g", &["-g"])]
    #[case::long_option("--no-gui", &["--no-gui"])]
    #[case::word("client", &["client"])]
    #[case::url("https://x/pack.toml?t=1%20", &["https://x/pack.toml?t=1%20"])]
    #[case::path_with_a_space(r"D:\Мои паки\pack.toml", &[r"D:\Мои паки\pack.toml"])]
    #[case::apostrophe_inside("D:/Bob's packs/pack.toml", &["D:/Bob's packs/pack.toml"])]
    #[case::value("--config=a.toml", &["--config=a.toml", "a.toml"])]
    #[case::value_with_equals("--a=b=c", &["--a=b=c", "b=c"])]
    #[case::option_as_value("--a=--b=c", &["--a=--b=c", "--b=c", "c"])]
    #[case::url_as_value("--a=HTTPS://x/y", &["--a=HTTPS://x/y", "HTTPS://x/y"])]
    fn should_name_what_to_look_for_when_an_argument_is_plain(
        #[case] argument: &str,
        #[case] expected: &[&str],
    ) {
        let names: Vec<_> = names_in_argument(argument)
            .unwrap()
            .into_iter()
            .map(|name| name.text)
            .collect();

        assert_eq!(names, expected);
    }

    #[rstest]
    #[case::share(r"\\srv\x.jar")]
    #[case::share_root(r"\\srv")]
    #[case::share_with_slashes("//srv/x")]
    #[case::share_with_both(r"/\srv\x")]
    #[case::verbatim(r"\\?\C:\x.jar")]
    #[case::global_root(r"\\?\GLOBALROOT\Device\Mup\srv\x.jar")]
    #[case::nt_path(r"\??\UNC\srv\x.jar")]
    #[case::device("nul")]
    #[case::device_with_extension("lib/COM1.jar")]
    #[case::stream("x.txt:y.jar")]
    #[case::file_url("file:///x.jar")]
    #[case::drive_relative("C:x")]
    #[case::second_drive(r"C:\a:C:\b")]
    #[case::comma("a.jar,b.jar")]
    #[case::semicolon("a.jar;b.jar")]
    #[case::percent("%TEMP%/x.jar")]
    #[case::dollar("$HOME/x.jar")]
    #[case::quote("\"x\"")]
    #[case::glob("lib/*")]
    #[case::question_mark("lib/?.jar")]
    #[case::pipe("a|b")]
    #[case::control("a\nb")]
    #[case::argfile("@args.txt")]
    #[case::apostrophes("'x'")]
    #[case::home("~/x")]
    #[case::leading_space(" x")]
    #[case::trailing_space("x ")]
    #[case::class_path("-cp")]
    #[case::glued_value("-jx.jar")]
    #[case::short_with_value("-j=x.jar")]
    #[case::end_of_options("--")]
    #[case::dash("-")]
    #[case::nameless_option("--=x")]
    #[case::odd_option_name("--a.b")]
    #[case::way_up("missing/../mods/evil.jar")]
    #[case::way_up_in_url("https://x/../../mods/evil.jar")]
    #[case::share_as_value(r"--j=\\srv\x.jar")]
    #[case::list_as_value("--j=a.jar,b.jar")]
    #[case::list_in_url("https://x/a,b")]
    #[case::space_in_url("https://x/a b")]
    #[case::backslash_in_url(r"https://x\a")]
    fn should_not_tell_the_names_when_an_argument_may_hide_one(#[case] argument: &str) {
        assert_eq!(names_in_argument(argument), None);
    }

    #[rstest]
    #[case::word("client", true)]
    #[case::path(r"D:\packs\a-1_2.toml", true)]
    #[case::other_alphabet("пак.toml", true)]
    #[case::space("lib/a.bin lib/b.bin", false)]
    #[case::ampersand("a.bin&b.bin", false)]
    #[case::hash("a.bin#b.bin", false)]
    fn should_take_a_missing_file_for_an_answer_only_when_the_name_is_simple(
        #[case] argument: &str,
        #[case] expected: bool,
    ) {
        assert_eq!(
            names_in_argument(argument).unwrap()[0].can_be_missing,
            expected
        );
    }
}
