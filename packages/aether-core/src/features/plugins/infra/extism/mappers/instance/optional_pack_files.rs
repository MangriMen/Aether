use std::collections::HashSet;

use aether_core_plugin_api::v0::{OptionalPackFileDto, OptionalPackFilesDto};

use super::InvalidInstanceDescription;
use crate::{
    features::instance::{OptionalPackFile, OptionalPackFiles},
    shared::limits::{
        MAX_OPTIONAL_PACK_FILE_DESCRIPTION_CHARS, MAX_OPTIONAL_PACK_FILE_ID_LEN,
        MAX_OPTIONAL_PACK_FILE_NAME_CHARS, MAX_OPTIONAL_PACK_FILES,
    },
};

/// What a plugin lists goes to a window whole, so it is cut to what a window can show. A file
/// left out is not lost: the plugin goes by what the pack says of it.
impl From<OptionalPackFilesDto> for OptionalPackFiles {
    fn from(value: OptionalPackFilesDto) -> Self {
        let listed = value.files.len();
        let mut seen = HashSet::new();
        let files: Vec<_> = value
            .files
            .into_iter()
            .filter(|file| {
                !file.id.trim().is_empty()
                    && file.id.len() <= MAX_OPTIONAL_PACK_FILE_ID_LEN
                    && seen.insert(file.id.clone())
            })
            .take(MAX_OPTIONAL_PACK_FILES)
            .map(Into::into)
            .collect();
        if files.len() < listed {
            tracing::warn!(
                "Left out {} of {listed} optional files of a pack: a repeated or an invalid id, or too many",
                listed - files.len()
            );
        }

        Self {
            // Only warns of a move to another Minecraft: not worth losing the list.
            game: value.game.and_then(|game| {
                game.try_into()
                    .inspect_err(|err: &InvalidInstanceDescription| {
                        tracing::warn!("Ignoring the game of a pack with optional files: {err}");
                    })
                    .ok()
            }),
            files,
        }
    }
}

impl From<OptionalPackFileDto> for OptionalPackFile {
    fn from(value: OptionalPackFileDto) -> Self {
        let name = match value.name.trim() {
            "" => value.id.trim(),
            name => name,
        };

        Self {
            name: cut(name, MAX_OPTIONAL_PACK_FILE_NAME_CHARS),
            description: value
                .description
                .map(|text| cut(text.trim(), MAX_OPTIONAL_PACK_FILE_DESCRIPTION_CHARS))
                .filter(|text| !text.is_empty()),
            id: value.id,
            default_enabled: value.default_enabled,
            selected: value.selected,
            is_new: value.is_new,
        }
    }
}

fn cut(text: &str, max_chars: usize) -> String {
    text.chars().take(max_chars).collect()
}

#[cfg(test)]
mod tests {
    use aether_core_plugin_api::v0::{InstanceGameDto, ModLoaderDto};

    use super::*;

    fn file(id: &str, name: &str) -> OptionalPackFileDto {
        OptionalPackFileDto {
            id: id.to_owned(),
            name: name.to_owned(),
            description: None,
            default_enabled: true,
            selected: None,
            is_new: true,
        }
    }

    fn read(files: Vec<OptionalPackFileDto>) -> Vec<OptionalPackFile> {
        OptionalPackFiles::from(OptionalPackFilesDto { game: None, files }).files
    }

    #[test]
    fn should_keep_the_first_of_each_valid_id_in_order() {
        let files = read(vec![
            file("b", "B"),
            file(" ", "blank"),
            file("a", "A"),
            file("b", "again"),
            file(&"x".repeat(MAX_OPTIONAL_PACK_FILE_ID_LEN + 1), "long"),
        ]);

        let kept: Vec<_> = files.iter().map(|f| (&*f.id, &*f.name)).collect();
        assert_eq!(kept, [("b", "B"), ("a", "A")]);
    }

    #[test]
    fn should_cut_the_list_and_its_texts_when_they_are_too_long() {
        let mut files: Vec<_> = (0..=MAX_OPTIONAL_PACK_FILES)
            .map(|n| file(&n.to_string(), "mod"))
            .collect();
        files[0].name = "ж".repeat(MAX_OPTIONAL_PACK_FILE_NAME_CHARS + 1);
        files[0].description = Some("ж".repeat(MAX_OPTIONAL_PACK_FILE_DESCRIPTION_CHARS + 1));

        let files = read(files);

        assert_eq!(files.len(), MAX_OPTIONAL_PACK_FILES);
        assert_eq!(
            files[0].name.chars().count(),
            MAX_OPTIONAL_PACK_FILE_NAME_CHARS
        );
        assert_eq!(
            files[0].description.as_ref().unwrap().chars().count(),
            MAX_OPTIONAL_PACK_FILE_DESCRIPTION_CHARS
        );
    }

    #[test]
    fn should_show_the_id_when_the_name_is_blank() {
        assert_eq!(read(vec![file("mods/a", " ")])[0].name, "mods/a");
    }

    #[test]
    fn should_keep_the_files_when_the_game_is_invalid() {
        let files = OptionalPackFiles::from(OptionalPackFilesDto {
            game: Some(InstanceGameDto {
                game_version: "../1.21".to_owned(),
                mod_loader: ModLoaderDto::Fabric,
                loader_version: None,
            }),
            files: vec![file("a", "A")],
        });

        assert_eq!(files.game, None);
        assert_eq!(files.files.len(), 1);
    }
}
