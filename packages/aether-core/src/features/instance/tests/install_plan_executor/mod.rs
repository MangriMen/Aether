//! `InstallPlanExecutor` against mock providers and a recording downloader: refs resolved
//! through the provider chosen for their platform, each URL downloaded under the policy of the
//! provider that supplied it, and nothing in the instance until every file is downloaded.
//!
//! The network policies themselves — a plugin's URL refused outside its `allowed_hosts`, a hash
//! mismatch — are exercised with the real downloader in `plugins::tests::install_plan_download_test`.

mod cancel;
mod change_game;
mod common;
mod content_dependencies;
mod dependencies;
mod diff;
mod game_download;
mod install;
mod link_content_sources;
mod metadata_cache;
mod one_version;
mod overrides;
mod pack_edits;
mod progress_tree;
mod resolve;
mod rollback;
mod unlink_content_source;
