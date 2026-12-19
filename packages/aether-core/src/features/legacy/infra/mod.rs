mod detector;
pub mod import;
mod quarantine;
mod sqlite;

pub use detector::{LegacyRoots, LegacyState, detect_legacy};
pub use quarantine::quarantine_legacy;
pub use sqlite::{LEGACY_IMPORT_KEY, LegacyMarker, MarkerState, legacy_import_marker_state};
